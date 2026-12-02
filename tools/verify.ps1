# 用 Windows 自己的 API 校验光标文件：LoadCursorFromFile 成功 = 系统真的能用
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'dist\Windows\水豚噜噜光标'

Add-Type -Namespace LuLuVerify -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true, CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern System.IntPtr LoadCursorFromFile(string path);

[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
public static extern bool DestroyCursor(System.IntPtr hCursor);

[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true, CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern System.IntPtr LoadImage(System.IntPtr hinst, string name, uint type, int cx, int cy, uint fuLoad);
'@

$files = Get-ChildItem $dir -File | Where-Object { $_.Extension -in '.cur', '.ani' } | Sort-Object Name
$fail = 0
Write-Host ''
Write-Host "系统 API 校验：$($files.Count) 个光标文件" -ForegroundColor Cyan
Write-Host ('  ' + ('-' * 62))
foreach ($f in $files) {
  $h = [LuLuVerify.Native]::LoadCursorFromFile($f.FullName)
  if ($h -eq [IntPtr]::Zero) {
    $code = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
    Write-Host ("  ✗ {0} 加载失败（Win32 错误码 {1}）" -f $f.Name, $code) -ForegroundColor Red
    $fail++
    continue
  }
  [void][LuLuVerify.Native]::DestroyCursor($h)
  Write-Host ("  ✓ {0,-18} {1,7:N1} KB" -f $f.Name, ($f.Length / 1KB)) -ForegroundColor Green
}

Write-Host ''
if ($fail -gt 0) {
  Write-Host "  $fail 个文件无法被系统加载" -ForegroundColor Red
  exit 1
}
Write-Host '  ✓ 全部光标均可被 Windows 正常加载' -ForegroundColor Green
Write-Host ''
