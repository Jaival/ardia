param(
  [Parameter(Mandatory = $true)][string]$App,
  [int]$Port = 9334,
  [int]$WatchSeconds = 40
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "brand.ps1")

$scratch = Join-Path ([System.IO.Path]::GetTempPath()) "ardia-lite-smoke-$([guid]::NewGuid().ToString('N'))"
$copy = Join-Path $scratch "app"
$data = Join-Path $scratch "data"
New-Item -ItemType Directory -Force $data | Out-Null
Copy-Item -LiteralPath (Resolve-Path -LiteralPath $App).Path -Destination $copy -Recurse
New-Item -ItemType File -Force -Path (Join-Path $copy "Ardia.test-build") | Out-Null
$launcher = Join-Path $copy $LiteBrand.launcher
if (-not (Test-Path -LiteralPath $launcher -PathType Leaf)) { throw "smoke: '$App' has no $($LiteBrand.launcher)" }

$saved = @{}
foreach ($name in "ARDIA_BACKGROUND", "ARDIA_DATA_DIR", "ARDIA_REMOTE_DEBUGGING_PORT") { $saved[$name] = [Environment]::GetEnvironmentVariable($name) }
try {
  $env:ARDIA_BACKGROUND = "1"
  $env:ARDIA_DATA_DIR = $data
  $env:ARDIA_REMOTE_DEBUGGING_PORT = "$Port"
  Start-Process -FilePath $launcher -ArgumentList "--ardia-shell=webui" | Out-Null
  node (Join-Path $PSScriptRoot "smoke.mjs") $Port $WatchSeconds $LiteBrand.productName
  $code = $LASTEXITCODE
} finally {
  foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name]) }
  $prefix = $copy.TrimEnd("\") + "\"
  Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  $until = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $until) {
    try { Remove-Item -LiteralPath $scratch -Recurse -Force; break } catch { Start-Sleep -Milliseconds 500 }
  }
}
exit $code
