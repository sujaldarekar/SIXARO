# SIXARO

**A webcam-controlled 3D cricket game.**

SIXARO transforms an ordinary pen into a virtual cricket
controller using computer vision, motion tracking and
real-time 3D graphics.

## Development Status

- Version: 1.0.0 RC.2
- Distribution: Source-only release candidate
- Public playable release: Pending licensing clearance

## Features

- Webcam-controlled batting
- Keyboard fallback controls
- Directional swings and dynamic shot power
- Realistic cricket physics
- Advanced bowling and fielding
- Practice, career and tournament modes
- Local and LAN multiplayer
- Cinematic cameras and instant replays
- Background music and audio controls
- Persistent game progress
- Windows desktop application

## Technology Stack

- Python
- OpenCV
- Ultralytics YOLO11
- ONNX Runtime
- Three.js
- JavaScript
- Vite
- WebSockets
- Windows WebView2

## System Requirements

- Windows 10 or 11, 64-bit target
- WebGL-compatible graphics hardware
- Webcam and pen for motion-controlled batting
- Microsoft Edge WebView2 Runtime for desktop use

Windows 11 compatibility was verified on the development
computer. Other computers and Windows 10 have not been
independently verified.

## Verification History

The original development project passed:

| Test suite | Result |
|---|---|
| JavaScript | 116/116 |
| Python | 33/33 |
| Total | 149/149 |

These are historical development results, not fresh
verification of this source-only repository.

External beta testing and two-computer LAN verification
remain pending.

## Installation

See [INSTALLATION.md](INSTALLATION.md).

Required models and other assets are described in
[ASSETS.md](ASSETS.md).

This repository is not a complete playable distribution.

## License

Original SIXARO source code is licensed under AGPL-3.0.

Original dataset images and annotations are designated
CC BY 4.0 within the scope of the dataset license.

- [Source code license](LICENSE)
- [Dataset license](pen_dataset/LICENSE.md)
- [Dataset attribution](pen_dataset/ATTRIBUTION.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

Third-party assets retain their respective licenses.

## Credits

- Developer: Sujal Y. Darekar
- Ultralytics: Object detection technology
- Adobe Mixamo: Character and animations
- MediaPipe: Hand tracking technology
- Pixabay: Soundtrack source
- OpenCV: Computer vision
- Three.js: 3D rendering

---

**SIXARO - Cricket beyond the keyboard.**

## AI model preparation

[Model inventory](MODEL_PROVENANCE.md) and [training instructions](MODEL_REPRODUCIBILITY.md). All five model files remain excluded pending [clearance](MODEL_LICENSES.md).
