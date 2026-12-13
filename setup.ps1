# Jarvis inside Claude: sets up the voice and the "Jarvis" wake word on Windows.
# Run it from the folder you downloaded:  powershell -ExecutionPolicy Bypass -File .\setup.ps1
# To remove it again:                     powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Uninstall
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'

$dir     = Join-Path $env:USERPROFILE '.claude\jarvis'
$voice   = Join-Path $dir 'voice'
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Jarvis listener.vbs'

function Stop-Listener {
  Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" | Where-Object CommandLine -like '*Jarvis listener*' |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object CommandLine -like '*jarvis\voice\listener.ps1*' |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
}

if ($Uninstall) {
  Stop-Listener
  if (Test-Path $startup) { Remove-Item $startup -Force }
  Write-Host 'Wake word removed. Your settings stay in' $dir '(delete that folder to remove them too).'
  Write-Host 'To remove the look, run in Claude:  /plugin uninstall jarvis'
  return
}

# 1. Python 3.10 or newer.
$python = $null
foreach ($try in 'py -3', 'python', 'python3') {
  $parts = $try -split ' '
  $extra = @($parts | Select-Object -Skip 1)
  try {
    $exe = & $parts[0] @extra -c 'import sys; print(sys.executable if sys.version_info >= (3, 10) else "")' 2>$null
    if ($LASTEXITCODE -eq 0 -and $exe) { $python = "$exe".Trim(); break }
  } catch {}
}
if (-not $python) {
  # python.org installs that were not added to PATH
  $found = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python3*\python.exe') -ErrorAction SilentlyContinue |
    Where-Object { [int]($_.Directory.Name -replace '\D', '').Substring(1) -ge 10 } | Sort-Object FullName -Descending | Select-Object -First 1
  if ($found) { $python = $found.FullName }
}
if (-not $python) {
  Write-Host 'Python 3.10+ was not found. Install it from https://www.python.org/downloads/ (tick "Add to PATH"), then run this again.'
  exit 1
}
Write-Host "Python: $python"

# 2. The free neural voice (edge-tts). ffmpeg is needed to play it.
& $python -m pip install --user --quiet --disable-pip-version-check edge-tts
if ($LASTEXITCODE -ne 0) { Write-Host 'Could not install edge-tts; Jarvis will use the Windows voice instead.' }
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Host 'ffmpeg was not found, so Jarvis will use the Windows voice. For the British neural voice, run:'
  Write-Host '  winget install Gyan.FFmpeg'
}

# 3. Jarvis's folder, the voice scripts and the config the mod reads.
New-Item -ItemType Directory -Force $voice | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'voice\listener.ps1'), (Join-Path $PSScriptRoot 'voice\speak.py') $voice -Force
@{ python = $python } | ConvertTo-Json | Set-Content (Join-Path $dir 'config.json') -Encoding utf8

# 4. Start the wake-word listener at every login (it restarts itself if it stops), and now.
$listener = Join-Path $voice 'listener.ps1'
@"
' Starts the Jarvis wake-word listener at login and starts it again if it ever stops.
Set sh = CreateObject("WScript.Shell")
Do
  sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""$listener""", 0, True
  WScript.Sleep 5000
Loop
"@ | Set-Content $startup -Encoding ascii
Stop-Listener
Start-Process wscript.exe -ArgumentList "`"$startup`""

Write-Host ''
Write-Host 'Done. Say "Jarvis" and start talking: it turns on the Claude app''s mic, waits until you stop, and sends.'
Write-Host 'Log: ' (Join-Path $dir 'listener.log')
