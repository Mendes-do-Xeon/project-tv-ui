Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
sh.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -aon ^| findstr "":3740 "" ^| findstr ""LISTENING""') do taskkill /F /PID %a", 0, True
sh.Run "node """ & dir & "\server.js""", 0, False
