Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "cmd /c ""cd /d """ & WshShell.CurrentDirectory & """ && npx electron .""", 0, False
