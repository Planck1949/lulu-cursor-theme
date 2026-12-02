# 「水豚噜噜・鼠标指针主题」· Windows 一键安装
#
# 做三件事：
#   1. 逐个用 LoadCursorFromFile 验证光标文件（系统能加载才继续，避免把系统设置改坏）
#   2. 备份当前方案与 17 个光标项到 %LOCALAPPDATA%\LuLuCursors\backup.json
#   3. 写入 HKCU\Control Panel\Cursors 并立刻广播刷新

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$schemeName = '水豚噜噜'
$cursorDir  = Join-Path $PSScriptRoot '水豚噜噜光标'
$regPath    = 'HKCU:\Control Panel\Cursors'
$backupDir  = Join-Path $env:LOCALAPPDATA 'LuLuCursors'
$backupFile = Join-Path $backupDir 'backup.json'

# 系统光标项 -> 主题文件名
$roles = [ordered]@{
  'Arrow'       = 'Arrow.cur'
  'Help'        = 'Help.cur'
  'AppStarting' = 'AppStarting.cur'
  'Wait'        = 'Wait.cur'
  'Crosshair'   = 'Crosshair.cur'
  'IBeam'       = 'IBeam.cur'
  'NWPen'       = 'NWPen.cur'
  'No'          = 'No.cur'
  'SizeNS'      = 'SizeNS.cur'
  'SizeWE'      = 'SizeWE.cur'
  'SizeNWSE'    = 'SizeNWSE.cur'
  'SizeNESW'    = 'SizeNESW.cur'
  'SizeAll'     = 'SizeAll.cur'
  'UpArrow'     = 'UpArrow.cur'
  'Hand'        = 'Hand.cur'
  'Pin'         = 'Pin.cur'
  'Person'      = 'Person.cur'
}

if (-not (Test-Path $cursorDir)) {
  Write-Host "× 找不到光标目录：$cursorDir" -ForegroundColor Red
  exit 1
}

Add-Type -Namespace LuLu -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true, CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern System.IntPtr LoadCursorFromFile(string path);

[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
public static extern bool DestroyCursor(System.IntPtr hCursor);

[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, System.IntPtr pvParam, uint fWinIni);
'@

Write-Host ''
Write-Host '  🐹  水豚噜噜・鼠标指针主题' -ForegroundColor Yellow
Write-Host '  ----------------------------------------' -ForegroundColor DarkGray

# ---- 1. 校验 ---------------------------------------------------------------
$paths = [ordered]@{}
$broken = @()
foreach ($role in $roles.Keys) {
  $file = Join-Path $cursorDir $roles[$role]
  if (-not (Test-Path $file)) { $broken += "$role（文件缺失）"; continue }
  $handle = [LuLu.Native]::LoadCursorFromFile($file)
  if ($handle -eq [IntPtr]::Zero) {
    $broken += "$role（系统拒绝加载，错误码 $([System.Runtime.InteropServices.Marshal]::GetLastWin32Error())）"
  } else {
    [void][LuLu.Native]::DestroyCursor($handle)
    $paths[$role] = $file
  }
}
if ($broken.Count -gt 0) {
  Write-Host '× 以下光标文件校验失败，已中止安装：' -ForegroundColor Red
  $broken | ForEach-Object { Write-Host "   - $_" -ForegroundColor Red }
  exit 1
}
Write-Host "  ✓ 17 个光标文件全部通过系统校验" -ForegroundColor Green

# ---- 2. 备份 ---------------------------------------------------------------
if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir -Force | Out-Null }
if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }
$current = Get-ItemProperty -Path $regPath
$backup = @{ scheme = [string]$current.'(default)'; roles = @{} }
foreach ($role in $roles.Keys) {
  $val = $current.$role
  $backup.roles[$role] = if ($null -eq $val) { '' } else { [string]$val }
}
$backup | ConvertTo-Json -Depth 5 | Set-Content -Path $backupFile -Encoding UTF8
Write-Host "  ✓ 已备份当前光标方案到 $backupFile" -ForegroundColor Green

# ---- 3. 应用 ---------------------------------------------------------------
foreach ($role in $paths.Keys) {
  Set-ItemProperty -Path $regPath -Name $role -Value $paths[$role]
}
Set-ItemProperty -Path $regPath -Name '(default)' -Value $schemeName

# SPI_SETCURSORS = 0x0057, SPIF_UPDATEINIFILE | SPIF_SENDWININICHANGE = 0x0003
[void][LuLu.Native]::SystemParametersInfo(0x0057, 0, [IntPtr]::Zero, 0x0003)

Write-Host "  ✓ 已切换到「$schemeName」方案并立即生效" -ForegroundColor Green
Write-Host ''
Write-Host '  提示：个别已经打开的程序需要重开才会换成新指针。' -ForegroundColor DarkGray
Write-Host '  想换回去：双击「卸载噜噜光标.bat」。' -ForegroundColor DarkGray
Write-Host ''

