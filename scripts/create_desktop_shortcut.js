import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const appDir = 'c:\\Users\\lukas\\OneDrive\\Desktop\\newagent';
const desktopDir = 'C:\\Users\\lukas\\OneDrive\\Desktop';
const vbsLauncherPath = path.join(appDir, 'DevOpsLocalPilot_Launcher.vbs');
const shortcutPath = path.join(desktopDir, 'DevOpsLocalPilot.lnk');

// 1. Create Silent VBScript Launcher inside appDir
const vbsContent = `Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "${appDir}"
WshShell.Run "cmd.exe /c npx electron .", 0, False
`;

fs.writeFileSync(vbsLauncherPath, vbsContent, 'utf-8');
console.log('✅ Created Silent VBScript Launcher:', vbsLauncherPath);

// 2. Create Windows Shortcut (.lnk) using VBScript
const makeShortcutScript = path.join(appDir, 'scratch', 'make_shortcut.vbs');
const makeShortcutContent = `Set WshShell = CreateObject("WScript.Shell")
Set Shortcut = WshShell.CreateShortcut("${shortcutPath.replace(/\\/g, '\\\\')}")
Shortcut.TargetPath = "wscript.exe"
Shortcut.Arguments = """${vbsLauncherPath.replace(/\\/g, '\\\\')}"""
Shortcut.WorkingDirectory = "${appDir.replace(/\\/g, '\\\\')}"
Shortcut.Description = "DevOpsLocalPilot v2.0.0 Desktop AI Workstation"
Shortcut.Save
`;

fs.mkdirSync(path.join(appDir, 'scratch'), { recursive: true });
fs.writeFileSync(makeShortcutScript, makeShortcutContent, 'utf-8');

try {
  execSync(`cscript //Nologo "${makeShortcutScript}"`);
  console.log('✅ Created Windows Desktop Shortcut:', shortcutPath);
} catch (err) {
  console.error('Error creating shortcut via cscript:', err.message);
}
