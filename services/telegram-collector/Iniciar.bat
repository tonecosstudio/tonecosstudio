@echo off
setlocal
cd /d "%~dp0"
title Telegram Image Collector - Inicializacao

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 ou superior nao foi encontrado.
  echo Instale o Node.js LTS e execute este arquivo novamente.
  start "" "https://nodejs.org/"
  pause
  exit /b 1
)

node -e "const v=Number(process.versions.node.split('.')[0]); if(v<24) process.exit(1)" >nul 2>nul
if errorlevel 1 (
  echo Este projeto requer Node.js 24 ou superior.
  node --version
  pause
  exit /b 1
)

if not exist "node_modules\teleproto\package.json" (
  echo Instalando o unico componente externo necessario: teleproto...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo Falha ao instalar dependencias. Confira a conexao e tente novamente.
    pause
    exit /b 1
  )
)

node -e "fetch('http://127.0.0.1:17640/').then(async r=>process.exit(r.ok && (await r.text()).includes('Telegram Image Collector')?0:1)).catch(()=>process.exit(1))" >nul 2>nul
if errorlevel 1 (
  echo Iniciando host local...
  start "Telegram Image Collector Host" /min cmd.exe /c Host.cmd
  timeout /t 2 /nobreak >nul
) else (
  echo O host ja estava em execucao.
)

start "" "http://127.0.0.1:17640/"
echo.
echo Painel aberto no navegador.
echo O host continua ativo mesmo depois de fechar esta janela ou a aba.
echo Para encerrar o host, execute Parar.bat dentro desta pasta.
endlocal
