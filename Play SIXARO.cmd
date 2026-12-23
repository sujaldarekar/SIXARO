@echo off
cd /d "%~dp0"
"venv\Scripts\python.exe" -u launch.py %*
if errorlevel 1 (
  if /i not "%~1"=="--no-open" pause
  exit /b 1
)
