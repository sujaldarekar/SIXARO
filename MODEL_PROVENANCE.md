# RC.2 model inventory

All five files are excluded. Each falls below GitHub's [100 MiB limit](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files).

| File | Bytes | SHA256 |
|---|---:|---|
| yolo11n.pt | 5613764 | 0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1 |
| best.pt | 5470106 | fd324dc06fd285cf4b28258e504cdd2164578746c72b7be4853d2c63577e59b1 |
| last.pt | 5470106 | c5e03352ecf3901a358df36b48d17e495d6958d2882a1274688323d38aae87b1 |
| best.onnx | 10526717 | 35f574d9de655694701eabf434f29e3d68b708590170ef3990c9f9a891bc0c8f |
| hand_landmarker.task | 7819105 | fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1 |

## Lineage

- Root yolo11n.pt matches the [Ultralytics v8.3.0 release asset](https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt) by size and SHA256. The PyTorch DetectionModel records yolo11n.yaml, 8.2.100 and 2024-09-25. Release tag and producing software version differ. This identifies the bytes, without establishing the original download route or a unique release tag.
- Under `runs/detect/runs/sixaro_pen/weights/`, best.pt and last.pt are distinct PyTorch DetectionModel checkpoints dated 2026-12-15 (Ultralytics 8.4.239). Both reference yolo11n.pt and yolo11n.yaml. The training script and saved arguments support fine-tuning on the SIXARO v1 pen dataset. No contemporaneous hash log binds that run to the current base bytes.
- In the same folder, export_pen.py targets best.pt for best.onnx. Export metadata dated 2026-12-15 names Ultralytics 8.4.239, detect, stride 32, class 0 pen, batch 1, static dimensions, no simplification, no quantization or NMS requested. Graph opset 12. No embedded parent digest proves the exact conversion.
- models/hand_landmarker.task matches [Google MediaPipe Hand Landmarker float16 version 1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) by size and SHA256. Its ZIP contains hand_detector.tflite and hand_landmarks_detector.tflite for palm detection and landmark estimation. Legacy detection/hand_detector.py uses MediaPipe Tasks (1.4.0 installed) and OpenCV. The webcam server does not require it.

See [license decisions](MODEL_LICENSES.md) and [reproduction notes](MODEL_REPRODUCIBILITY.md).
