@echo off
setlocal
cd /d "%~dp0"
if not exist "%LOCALAPPDATA%\TelegramImageCollector" mkdir "%LOCALAPPDATA%\TelegramImageCollector"
set TG_COLLECTOR_PORT=17640
node "%~dp0host\server.js" >> "%LOCALAPPDATA%\TelegramImageCollector\host.log" 2>&1
endlocal
