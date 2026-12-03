@echo off
chcp 65001 >nul
setlocal
rem 只重新应用当前已安装的「雨后散步」光标（不覆盖你原来的还原点）
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$reg='HKCU:\Control Panel\Cursors'; $dir='%~dp0雨后散步光标';" ^
  "$map=@{Arrow='Arrow.cur';Help='Help.cur';AppStarting='AppStarting.cur';Wait='Wait.cur';Crosshair='Crosshair.cur';IBeam='IBeam.cur';NWPen='NWPen.cur';No='No.cur';SizeNS='SizeNS.cur';SizeWE='SizeWE.cur';SizeNWSE='SizeNWSE.cur';SizeNESW='SizeNESW.cur';SizeAll='SizeAll.cur';UpArrow='UpArrow.cur';Hand='Hand.cur'};" ^
  "foreach($k in $map.Keys){$p=Join-Path $dir $map[$k]; if(Test-Path $p){Set-ItemProperty -Path $reg -Name $k -Value $p}};" ^
  "Set-ItemProperty -Path $reg -Name '(default)' -Value '水豚噜噜・雨后散步';" ^
  "Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Accessibility' -Name CursorSize -Value 1 -Type DWord;" ^
  "Set-ItemProperty -Path $reg -Name CursorBaseSize -Value 32 -Type DWord;" ^
  "Add-Type -Namespace R -Name N -MemberDefinition '[System.Runtime.InteropServices.DllImport(\"user32.dll\")] public static extern bool SystemParametersInfo(uint a,uint b,System.IntPtr c,uint d);';" ^
  "[void][R.N]::SystemParametersInfo(0x0057,0,[IntPtr]::Zero,0x0003);" ^
  "Write-Host '  已重新应用「水豚噜噜・雨后散步」光标方案' -ForegroundColor Green"
echo.
pause
