param(
  [ValidateSet("install", "remove", "status")]
  [string]$Mode,
  [Parameter(Mandatory = $true)]
  [string]$ProjectRoot
)

$ErrorActionPreference = "Stop"
$TaskName = "OrdaX Telegram Image Collector"
$Root = [System.IO.Path]::GetFullPath($ProjectRoot)
$HostScript = Join-Path $Root "Host.cmd"
$User = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name

function Write-Result($Value, [int]$ExitCode = 0) {
  $Value | ConvertTo-Json -Depth 6 -Compress
  exit $ExitCode
}

try {
  $Task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue

  if ($Mode -eq "status") {
    if (-not $Task) {
      Write-Result @{ ok = $true; registered = $false; task = $TaskName }
    }
    $Info = Get-ScheduledTaskInfo -TaskName $TaskName -ErrorAction SilentlyContinue
    $Action = $Task.Actions | Select-Object -First 1
    $Trigger = $Task.Triggers | Select-Object -First 1
    Write-Result @{
      ok = $true
      registered = $true
      task = $TaskName
      state = [string]$Task.State
      user = $Task.Principal.UserId
      logonType = [string]$Task.Principal.LogonType
      runLevel = [string]$Task.Principal.RunLevel
      hidden = [bool]$Task.Settings.Hidden
      restartCount = [int]$Task.Settings.RestartCount
      restartInterval = [string]$Task.Settings.RestartInterval
      execute = $Action.Execute
      arguments = $Action.Arguments
      workingDirectory = $Action.WorkingDirectory
      trigger = [string]$Trigger.CimClass.CimClassName
      lastRunTime = if ($Info) { $Info.LastRunTime.ToString("o") } else { $null }
      lastTaskResult = if ($Info) { $Info.LastTaskResult } else { $null }
    }
  }

  if ($Mode -eq "remove") {
    if ($Task) {
      Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    }
    Write-Result @{ ok = $true; registered = $false; removed = [bool]$Task; task = $TaskName }
  }

  if (-not (Test-Path -LiteralPath $HostScript -PathType Leaf)) {
    throw "Host.cmd não existe em $Root."
  }

  $CommandProcessor = $env:ComSpec
  $Arguments = '/d /c ""' + $HostScript + '""'
  $Action = New-ScheduledTaskAction -Execute $CommandProcessor -Argument $Arguments -WorkingDirectory $Root
  $Trigger = New-ScheduledTaskTrigger -AtLogOn -User $User
  $Principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Limited
  $Settings = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)

  Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Description "Inicia o host local do Telegram Image Collector no logon do proprietário. Executa como o usuário atual, sem elevação e sem senha armazenada." -Force | Out-Null

  $Verified = Get-ScheduledTask -TaskName $TaskName -ErrorAction Stop
  $ExpectedUser = $User.Substring($User.LastIndexOf('\') + 1)
  $RegisteredUser = ([string]$Verified.Principal.UserId).Substring(([string]$Verified.Principal.UserId).LastIndexOf('\') + 1)
  if (-not $Verified -or $RegisteredUser -ne $ExpectedUser) {
    throw "A tarefa não foi registrada com a identidade esperada."
  }

  Write-Result @{
    ok = $true
    registered = $true
    task = $TaskName
    user = $User
    trigger = "AtLogOn"
    runLevel = "Limited"
    hidden = $true
    restartOnFailure = 5
    note = "O host inicia no próximo logon. A instância atual permanece ativa."
  }
}
catch {
  Write-Result @{ ok = $false; error = $_.Exception.Message; task = $TaskName } 1
}
