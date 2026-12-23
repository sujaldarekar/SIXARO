# SIXARO

**A webcam-controlled 3D cricket game.**

SIXARO transforms an ordinary pen into a virtual cricket controller using computer vision, motion tracking and real-time 3D graphics.

## Features

- Webcam-controlled batting
- Directional swings and dynamic shot power
- Realistic cricket physics
- Advanced bowling and fielding
- Practice, career and tournament modes
- Local and LAN multiplayer
- Cinematic cameras and instant replays
- Background music and audio controls
- Persistent game progress
- Standalone Windows application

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

- Windows 10 or 11, 64-bit
- Webcam
- Pen for motion-controlled batting
- WebGL-compatible graphics hardware
- Microsoft Edge WebView2 Runtime for the desktop application

## Running the Game

From the configured project directory, run:

```powershell
& ".\Play SIXARO.cmd"
```

## Development Status

- Version: 1.0.0 RC.1
- Original project JavaScript tests: 114/114 passed
- Original project Python tests: 28/28 passed
- Source-only production build: Passed
- Public release: Pending licensing verification

## Publication Status

This repository is a source-only release candidate.

- Source-only JavaScript tests: 98/114 passed.
- Remaining 16 tests require the excluded 3D batter model.
- Source-only Python tests have not been verified.
- Third-party runtime assets are excluded pending redistribution clearance.
- This repository is not yet a complete playable distribution.

See [ASSETS.md](ASSETS.md) for required assets.

## License

SIXARO's original source code is licensed under the GNU Affero General Public License v3.0.

Third-party models, animations, music and dependencies remain subject to their respective licenses. See THIRD_PARTY_NOTICES.md.

## Credits

- Ultralytics  -  object detection technology
- Adobe Mixamo  -  character and animations
- Pixabay  -  soundtrack source
- OpenCV  -  computer vision
- Three.js  -  3D rendering

---

**SIXARO  -  Cricket beyond the keyboard.**
