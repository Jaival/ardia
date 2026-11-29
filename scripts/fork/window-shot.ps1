<#
.SYNOPSIS
Saves what the screen shows of an Ardia Lite window, Mica and all, without taking focus.

.DESCRIPTION
A CDP screenshot has only the page's own pixels; the window manager draws Mica under them. This finds the frontmost
visible top-level window (at least 400 x 300) of the given process tree, raises it above other windows without activating it, copies its
rectangle from the screen and puts it back. A locked screen gives a black image.

.EXAMPLE
pwsh scripts/fork/window-shot.ps1 -ProcessId 1234 -Out shot.png
#>
param(
  [Parameter(Mandatory)][int]$ProcessId,
  [Parameter(Mandatory)][string]$Out
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class LiteWindowShot {
  public delegate bool EnumProc(IntPtr hwnd, IntPtr param);
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc proc, IntPtr param);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out Rect rect, int size);
  public static List<IntPtr> Windows(HashSet<uint> pids) {
    var found = new List<IntPtr>();
    EnumWindows((hwnd, _) => {
      uint pid;
      GetWindowThreadProcessId(hwnd, out pid);
      if (pids.Contains(pid) && IsWindowVisible(hwnd)) found.Add(hwnd);
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static Rect Bounds(IntPtr hwnd) {
    Rect rect;
    DwmGetWindowAttribute(hwnd, 9, out rect, Marshal.SizeOf(typeof(Rect)));
    return rect;
  }
}
"@

$tree = [System.Collections.Generic.HashSet[uint32]]::new()
$queue = [System.Collections.Generic.Queue[uint32]]::new()
$queue.Enqueue([uint32]$ProcessId)
$all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId
while ($queue.Count) {
  $id = $queue.Dequeue()
  if ($tree.Add($id)) { $all | Where-Object ParentProcessId -eq $id | ForEach-Object { $queue.Enqueue([uint32]$_.ProcessId) } }
}

$best = [LiteWindowShot]::Windows($tree) | Where-Object {
  $r = [LiteWindowShot]::Bounds($_)
  ($r.Right - $r.Left) -ge 400 -and ($r.Bottom - $r.Top) -ge 300
} | Select-Object -First 1
if (-not $best) { throw "window-shot: process $ProcessId has no visible window" }

$topmost = [IntPtr]::new(-1)
$notTopmost = [IntPtr]::new(-2)
$keepPlace = 0x0001 -bor 0x0002 -bor 0x0010
[void][LiteWindowShot]::SetWindowPos($best, $topmost, 0, 0, 0, 0, $keepPlace)
try {
  Start-Sleep -Milliseconds 400
  $r = [LiteWindowShot]::Bounds($best)
  $bitmap = [System.Drawing.Bitmap]::new($r.Right - $r.Left, $r.Bottom - $r.Top)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.CopyFromScreen($r.Left, $r.Top, 0, 0, $bitmap.Size)
  $bitmap.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
} finally {
  [void][LiteWindowShot]::SetWindowPos($best, $notTopmost, 0, 0, 0, 0, $keepPlace)
}
"window-shot: $Out"
