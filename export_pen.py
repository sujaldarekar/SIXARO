from ultralytics import YOLO
from pathlib import Path

model_path = "runs/detect/runs/sixaro_pen/weights/best.pt"

if not Path(model_path).exists():
    raise FileNotFoundError(f"Model not found: {model_path}")

print("Loading SIXARO pen detector...")

model = YOLO(model_path)

print("Exporting model to ONNX...")

model.export(
    format="onnx",
    imgsz=416,
    opset=12,
    simplify=False,
    dynamic=False
)

print("\nONNX export completed!")
print("Check the model's weights folder for best.onnx")