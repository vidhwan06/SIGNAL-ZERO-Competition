param(
  [Parameter(Mandatory = $true)] [string] $SourceModelDirectory,
  [string] $Destination = (Join-Path $PSScriptRoot '..\distribution\aura-vision-openvino\pilot-seed-422-clean')
)
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path $SourceModelDirectory).Path
$destination = [System.IO.Path]::GetFullPath($Destination)
if (Test-Path $destination) { throw "Refusing to overwrite existing model distribution: $destination" }
foreach ($name in @('best.xml', 'best.bin', 'model_metadata.json', 'metadata.yaml')) {
  if (-not (Test-Path (Join-Path $source $name) -PathType Leaf)) { throw "Required inference artifact missing: $name" }
}
$metadata = Get-Content (Join-Path $source 'model_metadata.json') -Raw | ConvertFrom-Json
if ($metadata.export_status -ne 'complete' -or $metadata.format -ne 'OpenVINO IR') { throw 'Source is not the complete frozen OpenVINO IR.' }
if ((Get-Item (Join-Path $source 'best.xml')).Length -ne $metadata.artifacts.'best.xml' -or (Get-Item (Join-Path $source 'best.bin')).Length -ne $metadata.artifacts.'best.bin') {
  throw 'Frozen model artifact sizes disagree with model metadata; refusing to package.'
}
$sourceHashes = @{}
foreach ($name in @('best.xml', 'best.bin', 'model_metadata.json', 'metadata.yaml')) {
  $sourceHashes[$name] = (Get-FileHash (Join-Path $source $name) -Algorithm SHA256).Hash.ToLowerInvariant()
}
New-Item -ItemType Directory -Force -Path $destination | Out-Null
foreach ($name in @('best.xml', 'best.bin', 'model_metadata.json', 'metadata.yaml')) {
  Copy-Item (Join-Path $source $name) (Join-Path $destination $name)
}
@'
Model metadata identifies this model as Ultralytics YOLO11n and declares AGPL-3.0.
Redistribution and combined-work obligations have not been legally reviewed. Do not distribute this package externally until cleared by the project owner/legal reviewer.
The metadata.yaml file is preserved with the model package as the available license declaration. No separate upstream license text was present in the inspected repository.
'@ | Set-Content (Join-Path $destination 'LICENSE-REVIEW.txt') -Encoding utf8
$checksums = foreach ($name in @('best.xml', 'best.bin', 'model_metadata.json', 'metadata.yaml')) {
  $file = Get-Item (Join-Path $destination $name)
  $hash = (Get-FileHash $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($hash -ne $sourceHashes[$name]) { throw "SHA256 mismatch after copying $name; distribution is incomplete or corrupt." }
  [pscustomobject]@{ file = $name; size_bytes = $file.Length; sha256 = $hash }
}
@{ model_identity = 'pilot-seed-422-clean'; format = 'OpenVINO IR FP32'; source = 'Existing local frozen artifact; no retraining or export'; files = @($checksums) } |
  ConvertTo-Json -Depth 5 | Set-Content (Join-Path $destination 'SHA256SUMS.json') -Encoding utf8
Write-Host "Model package created at $destination"
Get-Content (Join-Path $destination 'SHA256SUMS.json')
