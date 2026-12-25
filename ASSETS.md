# SIXARO - Asset Requirements

This RC.2 source-only repository intentionally excludes
binary assets pending redistribution review.

## Runtime Assets

| Asset | Required location |
|---|---|
| Batter model | frontend/public/models/batter.glb |
| Pen detection model | runs/detect/runs/sixaro_pen/weights/best.onnx |
| Hand tracking model | models/hand_landmarker.task |
| Background music | music/ikoliks_aj-baseball-rugby-cricket-hockey-golf-music-400862.mp3 |

## Development Assets

| Asset | Required location |
|---|---|
| Blender authoring model | frontend/public/models/SIXARO_NEW_BATTER.blend |
| YOLO11 base weights | yolo11n.pt |
| Training dataset | pen_dataset/ |

## Dataset

Original dataset images and annotations are designated
CC BY 4.0 under the documented license scope.

The dataset includes 121 images and 121 annotations across training, validation and testing splits. A sanitized YOLO configuration is included. Private provider metadata is excluded.

- [License](pen_dataset/LICENSE.md)
- [Attribution](pen_dataset/ATTRIBUTION.md)

## Asset Sources

- Adobe Mixamo: Character and animations
- Ultralytics: YOLO11 technology and base weights
- MediaPipe: Hand tracking
- Pixabay: Background soundtrack
- SIXARO: Custom dataset and pen model development

## Limitations

Missing assets may prevent gameplay, automated tests,
model training, audio playback and installer generation.

Third-party assets are not automatically covered by the
SIXARO source code license.

Asset acquisition and redistribution requirements must
be resolved before a complete playable public release.

## AI model preparation

The dataset is included. The hand task is optional for legacy prototypes. The webcam pen detector requires best.onnx. See [model locations and hashes](MODEL_PROVENANCE.md).
