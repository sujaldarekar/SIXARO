# SIXARO - Third-Party Notices

## Project License

Original SIXARO source code is licensed under AGPL-3.0.

## Software Dependencies

| Component | Expected upstream license |
|---|---|
| Ultralytics YOLO11 | AGPL-3.0 / Enterprise |
| OpenCV | Apache-2.0 |
| NumPy | BSD-3-Clause |
| ONNX Runtime | MIT |
| WebSockets | BSD-3-Clause |
| Three.js | MIT |
| Vite | MIT |
| Vite template assets | MIT |

This table is preliminary and does not replace complete
dependency-specific copyright and license notices.

Bundled components may have separate license obligations.

## Original Dataset

Copyright Sujal Y. Darekar.

Original images and annotations are designated CC BY 4.0
within the scope of the dataset license.

See:

- pen_dataset/LICENSE.md
- pen_dataset/ATTRIBUTION.md

Provider metadata, software, model weights and other
excluded materials are not covered by the dataset license.

## Excluded Assets

- Adobe Mixamo character and animations
- Pixabay soundtrack
- MediaPipe hand landmark model
- YOLO11 base weights
- Derived ONNX pen detection model
- Blender authoring assets

Each remains subject to applicable license conditions.

## Soundtrack

Title: Baseball Rugby Cricket Hockey Golf Music

Filename credit: ikoliks_aj

Source:
https://pixabay.com/music/main-title-baseball-rugby-cricket-hockey-golf-music-400862/

The project owner reports obtaining the soundtrack
directly from Pixabay and retaining its license certificate.

The soundtrack is excluded from this repository.
Redistribution conditions remain under review.

## Windows Runtime Dependencies

The original installer contains OpenCV-related runtime
components that require additional licensing review,
including FFmpeg and Intel IPP components.

Exact notices, applicable redistribution terms and
corresponding source obligations must be resolved before
distribution of the complete installer.

## Publication Status

This is a source-only RC.2 release candidate.

Complete installer publication remains pending:

- Third-party asset redistribution review
- Runtime dependency licensing compliance
- Applicable corresponding source requirements
- Final publication approval

This notice is not a certification of legal compliance.

## AI model preparation

Ultralytics YOLO11 architecture (training/yolo11.yaml), Ultralytics 8.4.239, AGPL-3.0. See [LICENSE](LICENSE) and [model-specific notices](MODEL_LICENSES.md). The trained PyTorch checkpoints are also excluded.
