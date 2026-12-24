"""Run from an isolated QA install with runtime/python.exe -I -B.
Pass the script's absolute path. Uses only seeded synthetic input.
"""
from hashlib import sha256
from pathlib import Path
from statistics import median
from time import perf_counter, process_time
import sys

import numpy as np
import onnxruntime as ort
from detection.pen_detector import PenDetector


def benchmark():
    root = Path.cwd()
    if not (root / 'SIXARO-QA-TEST').is_file() or not Path(sys.executable).is_relative_to(root / 'runtime'):
        raise RuntimeError('Run from the isolated installation with its own runtime')
    model = 'runs/detect/runs/sixaro_pen/weights/best.onnx'
    tensor = np.random.default_rng(124).random((1, 3, 416, 416), dtype=np.float32)
    frame = np.random.default_rng(125).integers(0, 256, (480, 640, 3), dtype=np.uint8)
    start = perf_counter()
    detector = PenDetector()
    print('session init ms', round((perf_counter()-start)*1000, 3))
    for arg in (detector.session.get_inputs()[0], detector.session.get_outputs()[0]):
        print(arg.name, arg.shape, arg.type)
    print(detector.session.get_providers())
    print('tensor hash', sha256(detector.preprocess(frame)[0].tobytes()).hexdigest())
    original = detector.preprocess
    def timed(frame):
        start = perf_counter()
        result = original(frame)
        timed.ms = (perf_counter()-start)*1000
        return result
    detector.preprocess = timed
    for _ in range(3):
        stages = []
        for i in range(55):
            start = perf_counter()
            detector.detect(frame)
            total = (perf_counter()-start)*1000
            if i >= 5:
                stages.append([total, timed.ms, detector.inference_ms,
                               total-timed.ms-detector.inference_ms])
        print('detect/prep/infer/remainder ms', np.median(stages, axis=0).round(3))
    reference = detector.session.run(None, {'images': tensor})[0]
    assert reference.shape == (1,5,3549) and reference.dtype == np.float32 and np.isfinite(reference).all()
    print('seed124', sha256(reference.tobytes()).hexdigest())
    for threads, mode in [(0,'default'), (1,'single'), (2,'two'), (4,'four'), (6,'six'),
                          (4,'parallel'), (4,'basic'), (4,'no_reuse')]:
        opts = ort.SessionOptions()
        opts.add_session_config_entry('session.intra_op.allow_spinning', '0')
        opts.intra_op_num_threads = threads
        if mode == 'parallel':
            opts.execution_mode = ort.ExecutionMode.ORT_PARALLEL
            opts.inter_op_num_threads = 2
            opts.add_session_config_entry('session.inter_op.allow_spinning', '0')
        if mode == 'basic':
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        if mode == 'no_reuse':
            opts.enable_mem_reuse = False
            opts.enable_mem_pattern = False
        session = ort.InferenceSession(model, sess_options=opts, providers=['CPUExecutionProvider'])
        times = []
        for i in range(35):
            if i == 5:
                cpu = process_time()
            start = perf_counter()
            output = session.run(None, {'images': tensor})[0]
            if i >= 5:
                times.append((perf_counter()-start)*1000)
        print(mode, 'median/p95/cpu ms', round(median(times),2), round(np.percentile(times,95),2),
              round((process_time()-cpu)*1000/30,2), 'max abs', np.max(np.abs(output-reference)))
        del session


if __name__ == '__main__':
    benchmark()
