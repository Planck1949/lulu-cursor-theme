# 「水豚噜噜・鼠标指针主题」· Windows 卸载 / 恢复默认指针
#
# 优先使用安装时留下的备份；没有备份就恢复成 Windows 自带的 Aero 指针。

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$regPath    = 'HKCU:\Control Panel\Cursors'
$backupFile = Join-Path (Join-Path $env:LOCALAPPDATA 'LuLuRainCursors') 'backup.json'

$roles = @('Arrow','Help','AppStarting','Wait','Crosshair','IBeam','NWPen','No',
           'SizeNS','SizeWE','SizeNWSE','SizeNESW','SizeAll','UpArrow','Hand','Pin','Person')

$defaults = @{
  'Arrow'       = 'aero_arrow.cur'
  'Help'        = 'aero_helpsel.cur'
  'AppStarting' = 'aero_working.ani'
  'Wait'        = 'aero_busy.ani'
  'Crosshair'   = 'cross_r.cur'
  'IBeam'       = 'beam_r.cur'
  'NWPen'       = 'pen_r.cur'
  'No'          = 'aero_unavail.cur'
  'SizeNS'      = 'aero_ns.cur'
  'SizeWE'      = 'aero_ew.cur'
  'SizeNWSE'    = 'aero_nwse.cur'
  'SizeNESW'    = 'aero_nesw.cur'
  'SizeAll'     = 'aero_move.cur'
  'UpArrow'     = 'aero_up.cur'
  'Hand'        = 'aero_link.cur'
  'Pin'         = 'aero_pin.cur'
  'Person'      = 'aero_person.cur'
}

Add-Type -Namespace LuLu -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, System.IntPtr pvParam, uint fWinIni);
'@

if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }

Write-Host ''
Write-Host '  🐹  水豚噜噜・鼠标指针主题 · 正在恢复' -ForegroundColor Yellow
Write-Host '  ----------------------------------------' -ForegroundColor DarkGray

if (Test-Path $backupFile) {
  $backup = Get-Content -Path $backupFile -Raw | ConvertFrom-Json
  foreach ($role in $roles) {
    $value = $backup.roles.$role
    if ([string]::IsNullOrWhiteSpace($value)) {
      Remove-ItemProperty -Path $regPath -Name $role -ErrorAction SilentlyContinue
    } else {
      Set-ItemProperty -Path $regPath -Name $role -Value $value
    }
  }
  Set-ItemProperty -Path $regPath -Name '(default)' -Value ([string]$backup.scheme)
  Write-Host "  ✓ 已按备份恢复（原方案：$($backup.scheme)）" -ForegroundColor Green
} else {
  $cursorRoot = Join-Path $env:SystemRoot 'Cursors'
  foreach ($role in $roles) {
    $file = Join-Path $cursorRoot $defaults[$role]
    Set-ItemProperty -Path $regPath -Name $role -Value $file
  }
  Set-ItemProperty -Path $regPath -Name '(default)' -Value ''
  Write-Host '  ✓ 没有找到备份，已恢复为 Windows 默认指针' -ForegroundColor Green
}

[void][LuLu.Native]::SystemParametersInfo(0x0057, 0, [IntPtr]::Zero, 0x0003)
Write-Host ''

