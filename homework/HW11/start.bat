@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto :nopy
py -3 server.py %*
goto :done
:nopy
python server.py %*
:done
if errorlevel 1 pause
endlocal
