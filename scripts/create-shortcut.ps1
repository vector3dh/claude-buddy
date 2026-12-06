# Creates a "Critter Buddy" shortcut on the desktop (with the pixel critter icon).
$app = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $app 'node_modules\electron\dist\Critter Buddy.exe'
if (-not (Test-Path $exe)) { $exe = Join-Path $app 'node_modules\electron\dist\electron.exe' }
if (-not (Test-Path $exe)) { Write-Error 'Electron is not installed yet. Run "npm install" first.'; exit 1 }

$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Critter Buddy.lnk'
$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($lnk)
$s.TargetPath = $exe
$s.Arguments = '"' + $app + '"'
$s.WorkingDirectory = $app
$s.IconLocation = (Join-Path $app 'icon.ico') + ',0'
$s.Description = 'Critter Buddy - desktop pet for Claude Code'
$s.Save()
Write-Output "Shortcut created: $lnk"
