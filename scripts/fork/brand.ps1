$ErrorActionPreference = "Stop"

$LiteRepository = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$LiteBrand = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot "brand.json") | ConvertFrom-Json

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

public static class LiteEngineBrand {
  static byte[] Terminated(string text, int length) {
    byte[] bytes = new byte[length];
    byte[] encoded = Encoding.Unicode.GetBytes(text);
    Buffer.BlockCopy(encoded, 0, bytes, 0, encoded.Length);
    return bytes;
  }

  public static List<long> Find(byte[] data, string text) {
    byte[] needle = Terminated(text, Encoding.Unicode.GetByteCount(text) + 2);
    var found = new List<long>();
    int at = 0;
    while (true) {
      int hit = new ReadOnlySpan<byte>(data, at, data.Length - at).IndexOf(needle);
      if (hit < 0) return found;
      found.Add(at + hit);
      at += hit + needle.Length;
    }
  }

  public static int Replace(string path, string from, string to) {
    byte[] data = File.ReadAllBytes(path);
    int length = Encoding.Unicode.GetByteCount(from) + 2;
    if (to.Length != from.Length) throw new InvalidDataException("'" + to + "' is not as long as '" + from + "': the engine keeps each name's length beside it, so a shorter name leaves a NUL inside the path");
    byte[] replacement = Terminated(to, length);
    List<long> hits = Find(data, from);
    foreach (long hit in hits) Buffer.BlockCopy(replacement, 0, data, (int)hit, length);
    if (hits.Count > 0) File.WriteAllBytes(path, data);
    return hits.Count;
  }

  public static int Count(string path, string text) {
    return Find(File.ReadAllBytes(path), text).Count;
  }
}
"@

function Copy-BrandedScripts([string]$Out) {
  $source = Join-Path $LiteRepository "scripts\windows"
  $target = Join-Path $Out "scripts\windows"
  New-Item -ItemType Directory -Force (Join-Path $target "installer") | Out-Null
  Get-ChildItem -LiteralPath $source -File | Copy-Item -Destination $target
  Get-ChildItem -LiteralPath (Join-Path $source "installer") -File | Copy-Item -Destination (Join-Path $target "installer")
  $iconFolder = Join-Path $Out "apps\browser\windows\Ardia"
  New-Item -ItemType Directory -Force $iconFolder | Out-Null
  Copy-Item -LiteralPath (Join-Path $LiteRepository "apps\browser\windows\Ardia\Ardia.ico") -Destination $iconFolder
  foreach ($file in $LiteBrand.scripts.PSObject.Properties) {
    $path = Join-Path $target $file.Name
    $text = [System.IO.File]::ReadAllText($path)
    foreach ($rule in $file.Value) {
      $count = ([regex]::Matches($text, [regex]::Escape($rule.from))).Count
      if ($count -ne $rule.count) { throw "brand: $($file.Name) holds '$($rule.from)' $count times, brand.json expects $($rule.count); upstream changed it, so update scripts/fork/brand.json" }
      $text = $text.Replace($rule.from, $rule.to)
    }
    [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding $false))
  }
  return $target
}

function Set-EngineBrand([string]$Root) {
  foreach ($rule in $LiteBrand.engine) {
    $path = Join-Path $Root $rule.file
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "brand: '$Root' has no $($rule.file)" }
    $count = [LiteEngineBrand]::Count($path, $rule.from)
    if ($count -eq 0 -and [LiteEngineBrand]::Count($path, $rule.to) -eq $rule.count) { continue }
    if ($count -ne $rule.count) { throw "brand: $($rule.file) holds '$($rule.from)' $count times, brand.json expects $($rule.count); the engine changed, so check the strings again (scripts/fork/brand.json)" }
    [void][LiteEngineBrand]::Replace($path, $rule.from, $rule.to)
    $left = [LiteEngineBrand]::Count($path, $rule.from)
    if ($left -ne 0) { throw "brand: $($rule.file) still holds '$($rule.from)' $left times" }
    Write-Output "brand: $($rule.file) now names '$($rule.to)' ($count places)"
  }
}
