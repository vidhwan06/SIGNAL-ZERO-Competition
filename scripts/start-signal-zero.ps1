[CmdletBinding(DefaultParameterSetName = 'Representative')]
param(
  [Parameter(ParameterSetName = 'Representative')][switch]$RepresentativeVision,
  [Parameter(ParameterSetName = 'Pilot')][switch]$PilotVision,
  [switch]$SkipInstall,
  [switch]$Development
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'signal-zero-processes.ps1')
$root = Split-Path -Parent $PSScriptRoot
$recordFile = Join-Path $root '.signal-zero-processes.json'
$python = Join-Path $root '.venv-aura\Scripts\python.exe'
$serviceScript = Join-Path $root 'ai\inference\local_service.py'
$vite = Join-Path $root 'node_modules\vite\bin\vite.js'
$logs = Join-Path $root 'runs\aura-vision\local-launcher'
$gamePort = if ($Development) { 5173 } else { 4173 }
$gameUrl = "http://127.0.0.1:$gamePort"
$healthUrl = 'http://127.0.0.1:8765/health'
$service = $null
$game = $null
$createdService = $false
$createdGame = $false

function Wait-SignalZeroReady($Process, $Name, $Probe, $LogPath) {
  $deadline = [DateTime]::UtcNow.AddSeconds(25)
  $details = 'No readiness response.'
  do {
    if ($Process.HasExited) { $details = "Exited with code $($Process.ExitCode)."; break }
    try { return (& $Probe) }
    catch {
      $details = if ($_.ErrorDetails.Message) { $_.ErrorDetails.Message } else { $_.Exception.Message }
      Start-Sleep -Milliseconds 300
    }
  } while ([DateTime]::UtcNow -lt $deadline)
  throw "$Name failed to start. $details See $LogPath."
}

$mutex = Enter-SignalZeroProcessLock
try {
  $record = if (Test-Path -LiteralPath $recordFile) { Get-Content -LiteralPath $recordFile -Raw | ConvertFrom-Json }
  $service = Get-SignalZeroProcess $record.service_pid $record.service_started $serviceScript
  $game = Get-SignalZeroProcess $record.game_pid $record.game_started $vite
  if ($game -and $gamePort -ne $(if ($record.game_port) { $record.game_port } else { 4173 })) {
    throw 'SIGNAL ZERO is already running in another mode. Stop the managed session with scripts/stop-signal-zero.ps1 before switching modes.'
  }
  if (-not $game -and (Test-SignalZeroPort $gamePort)) {
    throw "Port $gamePort already has a listener. Leave that listener running and use the other launcher mode, or stop it intentionally before retrying."
  }
  if (-not $service -and (Test-SignalZeroPort 8765)) {
    throw 'Port 8765 already has an unmanaged listener. Confirm it is your Vision service before reusing it separately, or stop the listener intentionally before retrying.'
  }
  if (-not (Test-Path -LiteralPath $python -PathType Leaf)) { throw 'AURA Python environment missing. Run scripts/setup-aura-windows.ps1.' }
  if (-not (Test-Path -LiteralPath $vite -PathType Leaf)) { throw 'Local Vite installation is missing. See docs/SZ-05C.7.md for dependency provisioning.' }
  $node = (Get-Command node -CommandType Application -ErrorAction Stop).Source
  $config = Get-Content -LiteralPath (Join-Path $root 'ai\inference\model_bundles.json') -Raw | ConvertFrom-Json
  $selected = if ($PilotVision) { 'pilot' } else { $config.default }
  $bundle = $config.$selected
  $model = [IO.Path]::GetFullPath((Join-Path $root $bundle.directory))
  foreach ($entry in $bundle.sha256.PSObject.Properties) {
    $artifact = Join-Path $model $entry.Name
    if (-not (Test-Path -LiteralPath $artifact -PathType Leaf)) { throw "AURA model artifact missing: $artifact. See docs/SZ-05C.7.md." }
    if ((Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash -ne $entry.Value) { throw "AURA model SHA-256 mismatch: $artifact. Restore the approved file." }
  }
  New-Item -Path $logs -ItemType Directory -Force | Out-Null

  if (-not $service) {
    $service = Start-Process -FilePath $python -ArgumentList @('-B', ('"{0}"' -f $serviceScript), '--model', ('"{0}"' -f $model), '--port', '8765') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'vision.log') -RedirectStandardError (Join-Path $logs 'vision-error.log') -PassThru
    $createdService = $true
    $health = Wait-SignalZeroReady $service 'OpenVINO service' { Invoke-RestMethod $healthUrl -TimeoutSec 2 } $logs
  } else { $health = Invoke-RestMethod $healthUrl -TimeoutSec 3 }
  if (-not $health.ready -or $health.model -ne $model -or @($health.execution_devices).Count -ne 1 -or $health.execution_devices[0] -ne 'CPU') {
    throw "The OpenVINO service is not ready on the requested CPU model. Check $healthUrl and $logs. To change bundles, stop managed Vision with scripts/stop-signal-zero.ps1 -VisionOnly."
  }

  if (-not $game) {
    if (-not $Development) {
      Push-Location $root
      try { npm run build; if ($LASTEXITCODE -ne 0) { throw 'Production game build failed. See the npm output above.' } }
      finally { Pop-Location }
    }
    $arguments = @(('"{0}"' -f $vite))
    if (-not $Development) { $arguments += 'preview' }
    $arguments += @('--host', '127.0.0.1', '--port', $gamePort, '--strictPort')
    $game = Start-Process -FilePath $node -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'game.log') -RedirectStandardError (Join-Path $logs 'game-error.log') -PassThru
    $createdGame = $true
    Wait-SignalZeroReady $game 'Game server' { Invoke-WebRequest $gameUrl -UseBasicParsing -TimeoutSec 2 } $logs | Out-Null
  } else { Invoke-WebRequest $gameUrl -UseBasicParsing -TimeoutSec 3 | Out-Null }

  @{
    service_pid = $service.Id; service_started = [string]($service.StartTime.ToFileTimeUtc())
    game_pid = $game.Id; game_started = [string]($game.StartTime.ToFileTimeUtc()); game_port = $gamePort
  } | ConvertTo-Json | Set-Content -LiteralPath $recordFile -Encoding UTF8
  if (-not $createdService) { Write-Host 'Reused the running OpenVINO service.' }
  if (-not $createdGame) { Write-Host 'Reused the running game server.' }
  Write-Host "SIGNAL ZERO ready at $gameUrl/?runtime=local"
  Write-Host "AURA Vision ready at $healthUrl (CPU, $selected bundle)"
  Write-Host 'Stop with scripts/stop-signal-zero.ps1. Add -VisionOnly to stop just inference.'
} catch {
  if ($createdGame) { Stop-SignalZeroProcess $game }
  if ($createdService) { Stop-SignalZeroProcess $service }
  throw
} finally { $mutex.ReleaseMutex(); $mutex.Dispose() }
