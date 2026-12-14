$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Get-Command py -ErrorAction SilentlyContinue
if (-not $python) { throw 'Python launcher (py.exe) is missing. Install Python 3.11 x64 and enable the Python launcher.' }
& py -3.11 --version
if ($LASTEXITCODE -ne 0) { throw 'Python 3.11 is required.' }
$venv = Join-Path $root '.venv-aura'
if (-not (Test-Path (Join-Path $venv 'Scripts\python.exe'))) {
  & py -3.11 -m venv $venv
  if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv-aura.' }
}
$pip = Join-Path $venv 'Scripts\python.exe'
& $pip -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare pip.' }
& $pip -m pip install -r (Join-Path $root 'ai\requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Pinned Python dependency installation failed.' }
Write-Host 'AURA Python runtime is ready. Provision the selected model locally as documented in docs/SZ-05C.7.md.'
