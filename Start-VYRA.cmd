@echo off
setlocal
cd /d "%~dp0"
set "mode=--open"
if /i "%~1"=="--check" set "mode=--check"
python.exe -c "import sys;sys.exit(sys.version_info < (3,10))" >nul 2>nul
if not errorlevel 1 goto found
py.exe -3 -c "import sys;sys.exit(sys.version_info < (3,10))" >nul 2>nul
if errorlevel 1 goto missing
py.exe -3 server.py %mode%
goto done
:found
python.exe server.py %mode%
:done
if not errorlevel 1 exit /b 0
echo Could not run VYRA. Check the message above and ensure the port is free.
pause
exit /b 1
:missing
echo Please install Python 3.10 or newer.
pause
exit /b 1
