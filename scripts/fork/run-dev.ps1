param(
  [int]$Port = 9333,
  [string]$DevRoot = (Join-Path $PSScriptRoot "..\..\..\win-dev"),
  [switch]$Rebuild
)

$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
New-Item -ItemType Directory -Force $DevRoot | Out-Null
$DevRoot = (Resolve-Path $DevRoot).Path
$engine = Join-Path $DevRoot "engine"
$app = Join-Path $DevRoot "ArdiaWebUI"

if (-not (Test-Path (Join-Path $engine "chrome.exe"))) {
  pwsh -NoProfile -File (Join-Path $repo "scripts\windows\fetch-engine.ps1") -Cpu x64 -Out $engine
  if ($LASTEXITCODE -ne 0) { throw "fetch-engine failed" }
  $Rebuild = $true
}

if ($Rebuild -or -not (Test-Path (Join-Path $app "Ardia.exe"))) {
  Push-Location $repo
  try {
    pnpm -C apps/desktop build:win
    if ($LASTEXITCODE -ne 0) { throw "build:win failed" }
    if (Test-Path $app) { Remove-Item -Recurse -Force $app }
    pwsh -NoProfile -File scripts/windows/assemble-webui.ps1 -Engine $engine -Ui apps/desktop/dist/win -Out $app -TestBuild -LauncherName Ardia.exe
    if ($LASTEXITCODE -ne 0) { throw "assemble-webui failed" }
  } finally { Pop-Location }
}

$data = Join-Path $DevRoot "data"
New-Item -ItemType Directory -Force $data | Out-Null
$env:ARDIA_DATA_DIR = $data
$env:ARDIA_REMOTE_DEBUGGING_PORT = "$Port"
$process = Start-Process -FilePath (Join-Path $app "Ardia.exe") -ArgumentList "--ardia-shell=webui" -PassThru
"Ardia test instance pid $($process.Id), data $data, CDP http://127.0.0.1:$Port"
