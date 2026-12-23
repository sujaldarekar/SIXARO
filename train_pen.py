
from ultralytics import YOLO
import torch

# Check training device
print("PyTorch:", torch.__version__)
print("Training device: CPU")

# Load lightweight YOLO model
model = YOLO("yolo11n.pt")

# Train custom pen detector
results = model.train(
    data="pen_dataset/data.yaml",
    epochs=60,
    imgsz=416,
    batch=4,
    device="cpu",
    workers=0,
    patience=15,
    project="runs",
    name="sixaro_pen",
    exist_ok=True,
    plots=True
)

print("\nTraining completed!")
print(f"Best model: {model.trainer.best}")
