# RC.2 model distribution decisions

Reviewed 2026-12-25. No model cleared for this commit.

## Ultralytics and SIXARO

All three PyTorch archives and the ONNX metadata declare AGPL-3.0. [Ultralytics YOLO11 guidance](https://docs.ultralytics.com/models/yolo11) applies that default to pretrained and custom-trained models. Its [licensing guidance](https://www.ultralytics.com/license) describes the community route as opening the full project. The reported questionnaire result lacks an underlying record here and grants no independent permission. No enterprise rights assumed.

- Hold the unchanged base until the preferred form for modification and any required matching upstream source delivery are established. A matching release download alone does not settle that question.
- SIXARO fine-tuned YOLO11n. Treat best.pt, last.pt and the ONNX conversion as covered derivatives. Conversion provides no separate permission. Both trained archives also contain machine paths. Keep them private pending a verified recipient-safe source package.
- Retain Ultralytics notices, license and warranty terms. Identify SIXARO modifications and dates. See [source requirements](CORRESPONDING_SOURCE.md) and the [AGPL text](LICENSE).
- The installed Ultralytics 8.4.239 architecture YAML is included verbatim as source with its upstream header and the repository AGPL text.
- The [CC BY 4.0 dataset](pen_dataset/LICENSE.md) covers original images and annotations only. Preserve [credit and license link](pen_dataset/ATTRIBUTION.md) and identify changes.

## Google MediaPipe

The [framework license](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) is Apache-2.0. The [task guide](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) and exact Google download establish identity. The bundle has no standalone license or NOTICE file. No verified grant or copyright statement specific to both bundled models was identified. Hold until terms covering these exact assets and any attribution requirements are documented. If distributing Apache-covered software, supply its license, retain applicable notices, reproduce applicable NOTICE content and mark modified files.
