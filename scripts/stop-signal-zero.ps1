[CmdletBinding()]
param([switch]$VisionOnly)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'signal-zero-processes.ps1')
$root = Split-Path -Parent $PSScriptRoot
$file = Join-Path $root '.signal-zero-processes.json'
$mutex = Enter-SignalZeroProcessLock
try {
  if (-not (Test-Path -LiteralPath $file)) { Write-Host 'No managed SIGNAL ZERO session is recorded.'; return }
  $record = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
  $service = Get-SignalZeroProcess $record.service_pid $record.service_started (Join-Path $root 'ai\inference\local_service.py')
  $game = Get-SignalZeroProcess $record.game_pid $record.game_started (Join-Path $root 'node_modules\vite\bin\vite.js')
  Stop-SignalZeroProcess $service
  if ($VisionOnly -and $game) {
    $record.service_pid = $null
    if ($record.PSObject.Properties['service_started']) { $record.service_started = $null }
    $record | ConvertTo-Json | Set-Content -LiteralPath $file -Encoding UTF8
    Write-Host 'AURA Vision stopped. The game server is still running. Rerun the launcher in the same mode to restore Vision.'
  } else {
    Stop-SignalZeroProcess $game
    Remove-Item -LiteralPath $file -Force
    Write-Host 'Managed SIGNAL ZERO session stopped.'
  }
} finally { $mutex.ReleaseMutex(); $mutex.Dispose() }
