# Reproducing the RC.2 pen detector

Use a disposable working copy from its root. Training reuses an existing output directory. These instructions describe a future run.

1. Use Python 3.13 and an isolated environment. Install with `python -m pip install -r training/requirements-observed.txt`. These direct versions were observed on 2026-12-25. Historical wheel hashes, transitive lock, hardware and exact Python patch for training are unavailable.
2. Obtain the authorized [base checkpoint](MODEL_PROVENANCE.md) at the root and verify SHA256 before loading. Never load untrusted pickle checkpoints. The installed YOLO11 reference architecture is copied in training/yolo11.yaml. Scale n starts with 80 classes and the dataset overrides this to one.
3. Use pen_dataset/data.yaml. It resolves splits relative to the YAML directory by omitting the working-directory override. Train, validation and test have 85, 24 and 12 pairs respectively. Class 0 is pen. Labels include normalized polygon vertices. The Ultralytics detection loader derives bounding boxes from segments.
4. Run `python train_pen.py`. CPU, 416 pixels, batch 4, zero workers, patience 15 and 60 maximum epochs. Saved settings include seed 0, deterministic mode, automatic optimizer and augmentation parameters. Compare training/args.yaml (paths normalized) and training/results.csv (ends at epoch 54). The script uses library defaults for unspecified settings.
5. With the selected best.pt at the [recorded path](MODEL_PROVENANCE.md), run `python export_pen.py`. Its explicit static opset 12 ONNX settings supersede generic training export defaults. Compare graph and interface before deployment. Byte-identical regeneration is unproven.

For inference install `python -m pip install -r requirements.txt`. detection/pen_detector.py resizes with aspect ratio preserved, centers on padding value 114, converts BGR to RGB and divides by 255. ONNX Runtime CPU takes float32 images [1,3,416,416]. Transpose output0 [1,5,3549] after removing the batch axis for center x/y, width, height and pen score. Restore frame coordinates by removing padding and scale.
