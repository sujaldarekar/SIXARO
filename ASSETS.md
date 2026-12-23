# SIXARO — Asset Requirements

The SIXARO source code is licensed under AGPL-3.0. Third-party assets remain subject to their respective licenses.

Some binary assets are intentionally excluded from this repository pending redistribution clearance.

## Runtime Assets

| File | Required location |
|---|---|
| Batter model | `frontend/public/models/batter.glb` |
| Pen detection model | `runs/detect/runs/sixaro_pen/weights/best.onnx` |
| Hand tracking model | `models/hand_landmarker.task` |
| Background music | `music/ikoliks_aj-baseball-rugby-cricket-hockey-golf-music-400862.mp3` |

## Development Assets

| File | Required location |
|---|---|
| Blender authoring model | `frontend/public/models/SIXARO_NEW_BATTER.blend` |
| YOLO11 base weights | `yolo11n.pt` |

## Asset Credits

- Adobe Mixamo — character and animation assets.
- Ultralytics YOLO11 — object detection technology.
- MediaPipe — hand tracking technology.
- Pixabay — background soundtrack source.
- SIXARO — custom pen detection dataset and model development.

## Current Limitations

This source-only release is not a complete playable distribution.

Missing assets may prevent gameplay, automated tests, multiplayer services, soundtrack playback and installer generation.

Asset acquisition instructions and redistribution permissions must be finalized before a complete playable release is published.

Third-party assets are not automatically covered by the SIXARO source code license.