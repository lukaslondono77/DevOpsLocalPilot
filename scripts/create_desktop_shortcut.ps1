# PowerShell Script to Create Silent Launcher and Desktop Shortcut for DevOpsLocalPilot
$appDir = "c:\Users\lukas\OneDrive\Desktop\newagent"
$desktopDir = [Environment]::GetFolderPath('Desktop')
$vbsPath = Join-Path $appDir "DevOpsLocalPilot_Launcher.vbs"
$shortcutPath = Join-Path $desktopDir "DevOpsLocalPilot.lnk"

# 1. Create Silent VBScript Launcher (hides CMD window)
$vbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "$appDir"
WshShell.Run "cmd.exe /c npx electron .", 0, False
"@

[System.IO.File]::WriteAllText($vbsPath, $vbsContent)

# 2. Create Windows Desktop Shortcut (.lnk)
$WScriptShell = New-Object -ComObject WScript.Shell
$Shortcut = $WScriptShell.CreateShortcut($shortcutPath)
$Shortcut.TargetPath = "wscript.exe"
$Shortcut.Arguments = "`"$vbsPath`""
$Shortcut.WorkingDirectory = $appDir
$Shortcut.Description = "DevOpsLocalPilot v2.0.0 Desktop AI Workstation"
$Shortcut.Save()

Write-Host "SUCCESS: Created Silent Launcher at $vbsPath"
Write-Host "SUCCESS: Created Desktop Shortcut at $shortcutPath"
