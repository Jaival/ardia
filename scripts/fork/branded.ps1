param(
  [Parameter(Mandatory = $true)][string]$Script,
  [hashtable]$Arguments = @{}
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "brand.ps1")

$scratch = Join-Path ([System.IO.Path]::GetTempPath()) "ardia-lite-scripts-$([guid]::NewGuid().ToString('N'))"
try {
  $scripts = Copy-BrandedScripts $scratch
  $path = Join-Path $scripts $Script
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "branded: scripts/windows has no $Script" }
  & $path @Arguments
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
} finally {
  if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force }
}
