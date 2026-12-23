# SIXARO Installation Guide

## Prerequisites

- Windows 10 or Windows 11 (64-bit)
- Python 3.13
- Node.js compatible with the project's Vite version
- Git
- Webcam
- WebGL-compatible graphics hardware
- Microsoft Edge WebView2 Runtime for the desktop application

## 1. Open the Project

Open PowerShell inside the downloaded SIXARO project directory.

## 2. Configure Python

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

## 3. Install Frontend Dependencies

```powershell
cd frontend
npm ci
cd ..
```

## 4. Verify Required Assets

Ensure the required runtime assets are available at their configured paths, including:

- Trained ONNX pen detection model
- GLB batter model and animations
- Background music
- Other required runtime models

Third-party assets must be obtained and used according to their respective licenses.

## 5. Launch SIXARO

```powershell
& ".\Play SIXARO.cmd"
```

The launcher starts the required local services.

| Service | Port |
|---|---|
| Frontend | 5173 |
| Webcam server | 8765 |
| Multiplayer server | 8770 |

Open http://127.0.0.1:5173/ if the browser does not open automatically.

## 6. Run Automated Tests

Python backend:

```powershell
python -m unittest discover -s tests -p "test_*.py"
```

JavaScript frontend:

```powershell
cd frontend
npm test
npm run build
cd ..
```

## 7. Troubleshooting

- Webcam unavailable: Close other applications using the camera.
- Port already occupied: Stop conflicting services.
- Pen detection unavailable: Verify the ONNX model path.
- Missing dependencies: Repeat the Python and frontend installation steps.
- Graphics issues: Update graphics drivers and verify WebGL support.

## 8. License

SIXARO's original source code is licensed under AGPL-3.0. Third-party assets and dependencies retain their respective licenses.

See LICENSE and THIRD_PARTY_NOTICES.md for additional information.