# Saves ordinary screenshots of the Magic Chess: Go Go window, only while it is
# the window in front. It never touches the game: no memory reading, no input,
# nothing hidden. Same as a screen recorder pointed at one window.
#
#   powershell -ExecutionPolicy Bypass -File scripts\capture.ps1            # every 2 s until Ctrl+C
#   powershell -ExecutionPolicy Bypass -File scripts\capture.ps1 -Once      # one shot (if the game is in front)
#   powershell -ExecutionPolicy Bypass -File scripts\capture.ps1 -Every 1 -Label encyclopedia
param(
  [double]$Every = 2,
  [string]$Label = "session",
  [switch]$Once,
  [string]$OutDir = (Join-Path $PSScriptRoot "..\captures")
)

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class Win {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
}
"@
[Win]::SetProcessDPIAware() | Out-Null

$dir = Join-Path $OutDir ("{0}-{1}" -f (Get-Date -Format "yyyyMMdd-HHmmss"), $Label)
New-Item -ItemType Directory -Force $dir | Out-Null
Write-Host "Saving to $dir (only while MagicChessGoGo is the window in front). Ctrl+C to stop."

$n = 0; $prevHash = $null
while ($true) {
  $h = [Win]::GetForegroundWindow()
  $sb = New-Object System.Text.StringBuilder 256
  [Win]::GetWindowText($h, $sb, 256) | Out-Null
  if ($sb.ToString() -eq "MagicChessGoGo" -and -not [Win]::IsIconic($h)) {
    $r = New-Object Win+RECT
    [Win]::GetWindowRect($h, [ref]$r) | Out-Null
    $w = $r.R - $r.L; $ht = $r.B - $r.T
    if ($w -gt 100 -and $ht -gt 100) {
      $bmp = New-Object System.Drawing.Bitmap $w, $ht
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
      $g.Dispose()
      $ms = New-Object System.IO.MemoryStream
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      $hash = [System.BitConverter]::ToString(
        [System.Security.Cryptography.MD5]::Create().ComputeHash($ms.ToArray()))
      if ($hash -ne $prevHash) {   # skip identical frames (menus sitting still)
        $n++
        $f = Join-Path $dir ("{0:D5}.png" -f $n)
        [System.IO.File]::WriteAllBytes($f, $ms.ToArray())
        $prevHash = $hash
        Write-Host "saved $f"
      }
      $ms.Dispose(); $bmp.Dispose()
    }
  } elseif ($Once) {
    Write-Host "MagicChessGoGo is not the window in front; nothing saved."
  }
  if ($Once) { break }
  Start-Sleep -Milliseconds ([int]($Every * 1000))
}
