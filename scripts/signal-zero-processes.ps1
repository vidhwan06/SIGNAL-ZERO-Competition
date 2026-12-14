function Enter-SignalZeroProcessLock {
  $mutex = New-Object System.Threading.Mutex($false, 'Local\SignalZeroLauncher')
  try {
    try { $acquired = $mutex.WaitOne(30000) }
    catch [System.Threading.AbandonedMutexException] { $acquired = $true }
    if (-not $acquired) { throw 'Another SIGNAL ZERO startup or shutdown is still running. Try again shortly.' }
    return $mutex
  } catch { $mutex.Dispose(); throw }
}

function Get-SignalZeroProcess($RecordedId, $StartedAt, $CommandPath) {
  if (-not $RecordedId) { return }
  $process = Get-Process -Id $RecordedId -ErrorAction SilentlyContinue
  if (-not $process) { return }
  if ($StartedAt) {
    if ([string]($process.StartTime.ToFileTimeUtc()) -eq [string]$StartedAt) { return $process }
    return
  }
  # Older launchers recorded only a PID. Require the original project command before touching it.
  $details = Get-CimInstance Win32_Process -Filter "ProcessId = $($process.Id)" -ErrorAction SilentlyContinue
  if ($details.CommandLine -and $details.CommandLine.Contains($CommandPath)) { return $process }
}

function Test-SignalZeroPort($Port) {
  $listeners = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
  return [bool]($listeners | Where-Object Port -eq $Port)
}

function Stop-SignalZeroProcess($Process) {
  if ($Process -and -not $Process.HasExited) {
    Stop-Process -InputObject $Process
    if (-not $Process.WaitForExit(5000)) { throw "Process $($Process.Id) did not exit." }
  }
}
