
from ultralytics import YOLO

model = YOLO(
    "runs/detect/runs/sixaro_pen/weights/best.pt"
)

print("Testing SIXARO pen detector...")

results = model.val(
    data="pen_dataset/data.yaml",
    split="test",
    imgsz=416,
    device="cpu"
)

print("\nTest completed!")
print("mAP50:", results.box.map50)
print("mAP50-95:", results.box.map)
