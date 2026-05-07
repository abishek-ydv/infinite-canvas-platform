$ErrorActionPreference = "Stop"

$appRoot = Split-Path -Parent $PSScriptRoot
$launcherPath = Join-Path $appRoot "Infinite Canvas.cmd"

if (-not (Test-Path -LiteralPath $launcherPath)) {
  throw "Could not find Infinite Canvas.cmd."
}

$desktopPath = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktopPath "Infinite Canvas.lnk"

$browserCandidates = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)

$iconPath = $browserCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $iconPath) {
  $iconPath = $launcherPath
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $launcherPath
$shortcut.WorkingDirectory = $appRoot
$shortcut.IconLocation = "$iconPath,0"
$shortcut.Description = "Open the local Infinite Canvas app"
$shortcut.Save()

Write-Host "Created shortcut: $shortcutPath"

