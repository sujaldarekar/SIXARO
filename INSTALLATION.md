# SIXARO - Installation Guide

## Important

This is the RC.2 source-only release candidate.
It does not contain every asset required for gameplay.

The complete Windows installer is not distributed
through this repository.

## Prerequisites

- Windows 10 or 11, 64-bit target
- Python 3.13
- Node.js compatible with the project's Vite version
- Git
- WebGL-compatible graphics hardware
- Microsoft Edge WebView2 Runtime for desktop use
- Webcam and pen for motion-controlled batting

The original project was verified on Windows 11.
Other systems have not been independently verified.

## 1. Configure Python

Open PowerShell inside the project directory.

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

## 2. Install Frontend Dependencies

```powershell
cd frontend
npm ci
cd ..
```

## 3. Configure Required Assets

See [ASSETS.md](ASSETS.md) for required paths.

Obtain and use assets according to their respective
licenses. This repository does not grant additional
third-party redistribution rights.

## 4. Launch SIXARO

```powershell
& ".\Play SIXARO.cmd"
```

Default local service ports:

| Service | Port |
|---|---|
| Frontend | 5173 |
| Webcam server | 8765 |
| Multiplayer server | 8770 |

Browser address: http://127.0.0.1:5173/

## 5. Optional Development Tests

Python:

```powershell
python -m unittest discover -s tests -p "test_*.py"
```

JavaScript:

```powershell
cd frontend
npm test
npm run build
cd ..
```

Tests requiring excluded assets may fail.
The current source-only RC.2 snapshot has not been
fully regression-tested.

## 6. Troubleshooting

- Webcam unavailable: Close conflicting applications.
- Keyboard fallback: Use available keyboard controls
  when webcam input is unavailable.
- Port occupied: Stop conflicting local services.
- Pen detection unavailable: Verify the ONNX model.
- Missing dependencies: Repeat installation steps.
- Graphics issues: Verify drivers and WebGL support.

## License

Original SIXARO source code is licensed under AGPL-3.0.
Third-party assets retain their respective licenses.

See LICENSE and THIRD_PARTY_NOTICES.md.
