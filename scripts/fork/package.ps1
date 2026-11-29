param(
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Engine = "",
  [string]$Version = "",
  [int]$Build = 0,
  [ValidateSet("x64")][string]$Cpu = "x64"
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "brand.ps1")

function Invoke-Checked([string]$what, [scriptblock]$run) {
  & $run
  if ($LASTEXITCODE) { throw "package: $what failed with exit code $LASTEXITCODE" }
}

New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path -LiteralPath $Out).Path
$ui = Join-Path $LiteRepository "apps\desktop\dist\win"
if (-not (Test-Path -LiteralPath (Join-Path $ui "index.html") -PathType Leaf)) { throw "package: build the UI first (pnpm -C apps/desktop build:win)" }
if (-not $Version) { $Version = & (Join-Path $LiteRepository "scripts\windows\project-version.ps1") }
if ($Build -le 0) { $Build = [int](git -C $LiteRepository rev-list --count HEAD) }

if (-not $Engine) {
  $Engine = Join-Path $Out "engine"
  if (-not (Test-Path -LiteralPath (Join-Path $Engine "chrome.exe") -PathType Leaf)) {
    Invoke-Checked "fetch-engine" { pwsh -NoProfile -File (Join-Path $LiteRepository "scripts\windows\fetch-engine.ps1") -Cpu $Cpu -Out $Engine }
  }
}

$coreRs = Join-Path $LiteRepository "packages\core-rs"
Push-Location $coreRs
try {
  Invoke-Checked "rustup toolchain install" { rustup toolchain install }
  Invoke-Checked "the migrator build" { cargo build --locked --release -p ardia-shell-migration --bin ardia-webui-migrate }
} finally { Pop-Location }
$migrator = Join-Path $coreRs "target\release\ardia-webui-migrate.exe"

$verifier = Join-Path $Out "update-verify"
Invoke-Checked "update-verify" { pwsh -NoProfile -File (Join-Path $LiteRepository "scripts\windows\update-verify.ps1") -Cpu $Cpu -Out $verifier }

$app = Join-Path $Out "ArdiaLite"
if (Test-Path -LiteralPath $app) { Remove-Item -LiteralPath $app -Recurse -Force }
Invoke-Checked "assemble-lite" { pwsh -NoProfile -File (Join-Path $PSScriptRoot "assemble-lite.ps1") -Engine $Engine -Ui $ui -Out $app -MigrateBin $migrator -UpdateVerify (Join-Path $verifier "ardia-update-verify.exe") -Shippable -Version $Version -Build $Build }
Invoke-Checked "dependency-check" { & (Join-Path $PSScriptRoot "branded.ps1") -Script dependency-check.ps1 -Arguments @{ App = $app } }

$installer = Join-Path $Out "installer"
Invoke-Checked "make-installer" { & (Join-Path $PSScriptRoot "branded.ps1") -Script make-installer.ps1 -Arguments @{ Source = $app; Out = $installer; Cpu = $Cpu; Version = $Version } }
$setup = Join-Path $installer "ArdiaLite-Setup-$Cpu.exe"
if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw "package: make-installer wrote no $setup" }
Write-Output "package: Ardia Lite $Version build $Build is $app and $setup"
