param(
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$appRoot = Split-Path -Parent $PSScriptRoot
$indexPath = Join-Path $appRoot "index.html"

if (-not (Test-Path -LiteralPath $indexPath)) {
  throw "Could not find index.html next to the launcher."
}

$browserCandidates = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)

$browser = $browserCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1

if (-not $browser) {
  throw "Could not find Microsoft Edge or Google Chrome. Install one of them, then run this launcher again."
}

$profilePath = Join-Path $appRoot ".local-app-profile"

$appUrl = ([System.Uri]$indexPath).AbsoluteUri
$arguments = @(
  "--app=`"$appUrl`"",
  "--user-data-dir=`"$profilePath`"",
  "--no-first-run",
  "--disable-extensions",
  "--window-size=1440,960"
)

if ($DryRun) {
  [PSCustomObject]@{
    Browser = $browser
    AppUrl = $appUrl
    ProfilePath = $profilePath
    Arguments = ($arguments -join " ")
  }
  return
}

New-Item -ItemType Directory -Force -Path $profilePath | Out-Null
Start-Process -FilePath $browser -ArgumentList $arguments -WorkingDirectory $appRoot
