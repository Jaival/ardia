param([Parameter(Mandatory = $true)][string]$Root)

$ErrorActionPreference = "Stop"
$prefix = $Root.TrimEnd("\") + "\"
$ours = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) })
$ids = @($ours | ForEach-Object { [int]$_.ProcessId })
$privateWorkingSet = @{}
if ($ids.Count) {
  Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess, WorkingSetPrivate | Where-Object { $ids -contains [int]$_.IDProcess } | ForEach-Object { $privateWorkingSet[[int]$_.IDProcess] = [long]$_.WorkingSetPrivate }
}
$rows = foreach ($process in $ours) {
  $kind = if ($process.CommandLine -match "--type=([\w-]+)") { $Matches[1] } else { "browser" }
  if ($kind -eq "utility" -and $process.CommandLine -match "--utility-sub-type=([\w.]+)") { $kind = "utility:" + ($Matches[1] -split "\.")[-1] }
  if ($kind -eq "renderer" -and $process.CommandLine -match "--extension-process") { $kind = "renderer:extension" }
  [pscustomobject]@{
    pid = [int]$process.ProcessId
    kind = $kind
    privateBytes = [long]$process.PrivatePageCount
    privateWorkingSet = [long]($privateWorkingSet[[int]$process.ProcessId] ?? 0)
  }
}
ConvertTo-Json -Compress -InputObject @($rows)
