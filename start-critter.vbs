' Starts Critter Buddy without a console window.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
exe = dir & "\node_modules\electron\dist\Critter Buddy.exe"
If Not fso.FileExists(exe) Then exe = dir & "\node_modules\electron\dist\electron.exe"
If Not fso.FileExists(exe) Then
  MsgBox "Electron is not installed yet. Run ""npm install"" in " & dir & " first.", 48, "Critter Buddy"
  WScript.Quit 1
End If
sh.CurrentDirectory = dir
sh.Run """" & exe & """ .", 0, False
