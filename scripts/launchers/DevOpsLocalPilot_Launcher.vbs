Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "c:\Users\lukas\OneDrive\Desktop\newagent"
WshShell.Run "cmd.exe /c npx electron .", 0, False
