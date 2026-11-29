param(
  [Parameter(Mandatory = $true)][string]$Engine,
  [string]$Ui = "apps/desktop/dist/win",
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$MigrateBin,
  [string]$UpdateVerify,
  [switch]$TestBuild,
  [switch]$Shippable,
  [string]$Version = "",
  [int]$Build = 0,
  [string]$VcRedist = ""
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "brand.ps1")

$scratch = Join-Path ([System.IO.Path]::GetTempPath()) "ardia-lite-scripts-$([guid]::NewGuid().ToString('N'))"
try {
  $scripts = Copy-BrandedScripts $scratch
  if ($Build -gt 0 -and -not $Version) { $Version = & (Join-Path $LiteRepository "scripts\windows\project-version.ps1") }
  $arguments = @{
    Engine = (Resolve-Path -LiteralPath $Engine).Path
    Ui = (Resolve-Path -LiteralPath $Ui).Path
    Out = [System.IO.Path]::GetFullPath($Out)
    LauncherName = $LiteBrand.launcher
    AppIcon = Join-Path $LiteRepository "apps\browser\windows\Ardia\Ardia.ico"
  }
  if ($MigrateBin) { $arguments.MigrateBin = $MigrateBin }
  if ($UpdateVerify) { $arguments.UpdateVerify = $UpdateVerify }
  if ($TestBuild) { $arguments.TestBuild = $true }
  if ($Shippable) { $arguments.Shippable = $true }
  if ($Version) { $arguments.Version = $Version }
  if ($Build -gt 0) { $arguments.Build = $Build }
  if ($VcRedist) { $arguments.VcRedist = $VcRedist }
  & (Join-Path $scripts "assemble-webui.ps1") @arguments
  Set-EngineBrand $arguments.Out
} finally {
  if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force }
}
