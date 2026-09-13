@echo off
title AetherFlow OS v5.0 - Smart Launcher
color 0b

echo ===================================================
echo    AetherFlow OS v5.0 (BETA) - System Boot Sequence
echo ===================================================
echo.

:: 1. Check if Python is installed
python --version >nul 2>&1
IF %ERRORLEVEL% NEQ 0 (
    color 0c
    echo [ERROR] Python is not installed or not added to PATH! 
    echo Please install Python to run AetherFlow OS.
    pause
    exit /b
)

:: 2. Setup Virtual Environment (First time only)
IF NOT EXIST "venv\Scripts\activate.bat" (
    echo [*] First time setup detected. Creating Virtual Environment...
    python -m venv venv
)

:: 3. Activate Virtual Environment
call venv\Scripts\activate.bat

:: 4. Update pip silently to avoid warnings
echo [*] Checking system engine...
python -m pip install --upgrade pip -q --disable-pip-version-check

:: 5. Smart check and install for missing dependencies
echo [*] Verifying libraries and dependencies...
pip install -r requirements.txt -q --disable-pip-version-check

:: 6. Launch Sequence
echo.
echo [*] All systems GO! Igniting Local Server...
echo [*] The dashboard will open in your default browser shortly...

:: Open browser in parallel after 3 seconds
start "" cmd /c "timeout /t 3 >nul && start http://127.0.0.1:5000"

:: Start the Flask/Waitress server
python server.py

:: If the server crashes, keep the window open to read the error
echo.
color 0c
echo [SYSTEM HALTED] The server has stopped unexpectedly. Check the logs above.
pause