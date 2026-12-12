$ErrorActionPreference = 'Stop'
$listener = Get-NetTCPConnection -LocalPort 17640 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $listener) { Write-Output 'Telegram Image Collector ja esta parado.'; exit 0 }
$process = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $listener.OwningProcess)
if (-not $process -or $process.Name -ne 'node.exe' -or $process.CommandLine -notmatch 'host[\\/]+server\.js') {
  Write-Output 'A porta 17640 pertence a outro processo. Nenhum processo foi encerrado.'; exit 2
}
Stop-Process -Id $listener.OwningProcess -Force
Write-Output 'Host do Telegram Image Collector encerrado. Banco, login e downloads foram preservados.'
