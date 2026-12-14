# Jarvis wake-word listener. Runs hidden from Windows start-up.
# Say "Jarvis" -> rising chime, the orb spins -> say your request -> falling chime. The words are
# written to ~\.claude\jarvis\inbox\, and the Jarvis mod in the Claude chat on screen sends them.
# The wake word is heard by Windows' offline recognizer, on this PC. Only the request said after the
# chime goes to Microsoft's online recognizer (Settings > Privacy & security > Speech > Online speech
# recognition must be on); if that fails, the offline one is used.
# Several times a second it writes ~\.claude\jarvis\state.json (state + mic level) for the orb.
$ErrorActionPreference = 'Stop'
$root   = Join-Path $env:USERPROFILE '.claude\jarvis'
$inbox  = Join-Path $root 'inbox'
$log    = Join-Path $root 'listener.log'
$stateFile = Join-Path $root 'state.json'
$pause  = Join-Path $root 'paused'      # if this file exists, the listener ignores the wake word
New-Item -ItemType Directory -Force $inbox | Out-Null

function Write-Log($msg) {
  Add-Content -Path $log -Value "$(Get-Date -Format s) $msg" -Encoding utf8
  # keep the log short
  if ((Get-Item $log).Length -gt 200KB) { Get-Content $log -Tail 300 | Set-Content $log -Encoding utf8 }
}

# Writes the state for the orb in one step (temp file, then rename), so the mod never reads half a file.
function Set-State([string]$state, [int]$level = 0) {
  $tmp = "$stateFile.tmp"
  $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  try {
    [IO.File]::WriteAllText($tmp, "{`"state`":`"$state`",`"level`":$level,`"t`":$now}")
    Move-Item -Force $tmp $stateFile
  } catch {
    # the mod was reading it at that instant; the next write a quarter second later will do
  }
}

function Wait-Op($op, $type) {
  $task = $script:asTask.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $task.Wait(-1)
  $task.Result
}

# One listener only.
$mutex = New-Object System.Threading.Mutex($false, 'Global\JarvisWakeListener')
if (-not $mutex.WaitOne(0)) { exit 0 }

# Only one listener may run: two copies each pressed Claude's mic button, so one switched it on and
# the other off, losing dictation (found 2026-12-13). A second copy waits here instead of listening.
$script:single = New-Object System.Threading.Mutex($false, 'Local\JarvisListener')
if (-not $script:single.WaitOne(0)) { Start-Sleep -Seconds 60; exit }
Add-Type -AssemblyName System.Speech
$culture = New-Object System.Globalization.CultureInfo('en-US')

# Wake engine: listens only for the wake phrases (anything may follow them), next to a "garbage"
# grammar that soaks up all other speech. Tested 2026-12-11 on 45 voice clips, clean and with
# noise/echo added: this caught 20/20 "Jarvis" phrases at confidence 0.92+, while the older
# list-plus-dictation setup missed 9/20 on noisy audio (dictation heard "John").
$wake = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
$wakeWords = New-Object System.Speech.Recognition.Choices
$wakeWords.Add([string[]]@('jarvis', 'hey jarvis', 'okay jarvis', 'yo jarvis'))
$wakeBuilder = New-Object System.Speech.Recognition.GrammarBuilder
$wakeBuilder.Culture = $culture
$wakeBuilder.Append($wakeWords)
$wakeBuilder.AppendWildcard()
$wakeGrammar = New-Object System.Speech.Recognition.Grammar($wakeBuilder)
$wakeGrammar.Name = 'wake'
$wake.LoadGrammar($wakeGrammar)
$garbageBuilder = New-Object System.Speech.Recognition.GrammarBuilder
$garbageBuilder.Culture = $culture
$garbageBuilder.AppendWildcard()
$garbageGrammar = New-Object System.Speech.Recognition.Grammar($garbageBuilder)
$garbageGrammar.Name = 'garbage'
$wake.LoadGrammar($garbageGrammar)
$wake.SetInputToDefaultAudioDevice()
# A test hook: creating this file acts as if "Jarvis" was heard.
$trigger = Join-Path $root 'trigger'

# Offline fallback for the request.
$dictate = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
$dictate.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
$dictate.InitialSilenceTimeout = [TimeSpan]::FromSeconds(6)
$dictate.EndSilenceTimeout = [TimeSpan]::FromSeconds(1.2)
$dictate.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromSeconds(1.5)
$dictate.BabbleTimeout = [TimeSpan]::FromSeconds(20)

# The accurate online recognizer for the request.
$online = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.SpeechRecognition.SpeechRecognizer, Windows.Media.SpeechRecognition, ContentType = WindowsRuntime]
  $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $online = New-Object Windows.Media.SpeechRecognition.SpeechRecognizer
  $compiled = Wait-Op ($online.CompileConstraintsAsync()) ([Windows.Media.SpeechRecognition.SpeechRecognitionCompilationResult])
  if ($compiled.Status -ne 'Success') { throw "compile $($compiled.Status)" }
  $online.Timeouts.InitialSilenceTimeout = [TimeSpan]::FromSeconds(6)
  $online.Timeouts.EndSilenceTimeout = [TimeSpan]::FromSeconds(1.2)
} catch {
  Write-Log "online recognizer unavailable, using offline: $($_.Exception.Message)"
  $online = $null
}

# Listens once for the request after the chime (the wake engine is stopped meanwhile).
# Returns the text, or '' when nothing was understood.
function Get-Request {
  if ($null -ne $online) {
    try {
      $res = Wait-Op ($online.RecognizeAsync()) ([Windows.Media.SpeechRecognition.SpeechRecognitionResult])
      Write-Log "online: $($res.Status) '$($res.Text)'"
      if ($res.Status -eq 'Success' -and -not [string]::IsNullOrWhiteSpace($res.Text)) { return $res.Text.Trim() }
      if ($res.Status -eq 'Success') { return '' }
    } catch {
      Write-Log "online error: $($_.Exception.Message)"
    }
  }
  $dictate.SetInputToDefaultAudioDevice()
  $said = $dictate.Recognize()
  $dictate.SetInputToNull()
  if ($null -eq $said) { return '' }
  return $said.Text.Trim()
}

# --- Claude's own voice typing -------------------------------------------------------------
# On "Jarvis", the listener switches on the microphone button in the Claude window (the owner's
# own dictation, with the words showing in the message box), waits until 3 seconds pass with no
# new words and no sound, switches it off and presses Send. It finds the buttons through Windows
# UI Automation by their names; if Claude changes them, the old inbox route below takes over.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
$UIA = [Windows.Automation.AutomationElement]
$QUIET_SECONDS = 3
$NOTHING_SAID_SECONDS = 10
$MAX_SECONDS = 90
$LOUD = 5   # mic level (0-100) that counts as talking

# Finds the first element of a type whose name is one of $names. Asking Windows for the exact
# names is far faster than listing every element of the window (seconds faster on a long chat).
function Find-InClaude($window, $controlType, [string[]]$names) {
  $typeCond = New-Object Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [Windows.Automation.ControlType]::$controlType)
  $nameConds = [Windows.Automation.Condition[]]@($names | ForEach-Object { New-Object Windows.Automation.PropertyCondition($UIA::NameProperty, $_) })
  $nameCond = if ($nameConds.Count -eq 1) { $nameConds[0] } else { New-Object Windows.Automation.OrCondition($nameConds) }
  $window.FindFirst([Windows.Automation.TreeScope]::Descendants, (New-Object Windows.Automation.AndCondition($typeCond, $nameCond)))
}

# The Claude window that shows a message box (there can be other windows named Claude).
# Claude fills in its accessibility tree only once something asks, so the first look after the
# listener starts can come back empty (seen 2026-12-12): look up to three times.
function Find-ClaudeWindow {
  $cond = New-Object Windows.Automation.PropertyCondition($UIA::NameProperty, 'Claude')
  foreach ($try in 1..3) {
    foreach ($w in $UIA::RootElement.FindAll([Windows.Automation.TreeScope]::Children, $cond)) {
      if (Find-InClaude $w 'Edit' @('Prompt')) { return $w }
    }
    Start-Sleep -Milliseconds 400
  }
  return $null
}

# The mic level 0-100. The engine's level often reads 0, so "speech heard right now" counts as 30.
function Get-MicLevel {
  $lvl = $wake.AudioLevel
  if ($wake.AudioState -eq [System.Speech.Recognition.AudioState]::Speech -and $lvl -lt 30) { $lvl = 30 }
  return $lvl
}

# Pressing the mic button. A real mouse click is instant, but only lands when the button is on
# screen and nothing covers it (not on the lock screen), so the spot under it is checked first;
# the pointer jumps back at once. Otherwise UI Automation's toggle is used: it works hidden or
# covered but takes about 2.5 s (tested 2026-12-11), so it runs in the background.
Add-Type -Namespace JarvisWin -Name Mouse -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
[DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, System.UIntPtr e);
[DllImport("user32.dll")] public static extern System.IntPtr WindowFromPoint(POINT p);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint pid);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
public struct POINT { public int X; public int Y; }
'@
[JarvisWin.Mouse]::SetProcessDPIAware() | Out-Null
$script:pressJob = $null

function Press-Mic($mic, $window) {
  # a second toggle sent while the last one is still going through is ignored: wait for it
  if ($null -ne $script:pressJob) {
    $null = $script:pressJob.handle.AsyncWaitHandle.WaitOne(5000)
    $script:pressJob.ps.Dispose()
    $script:pressJob = $null
    Start-Sleep -Milliseconds 300
  }
  $wasOn = $mic.Current.Name -eq 'Stop dictation'
  if ((Click-Mic $mic $window) -and (Wait-Mic $mic (-not $wasOn) 0.6)) { return 'click' }
  $ps = [powershell]::Create().AddScript({ param($el) $el.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern).Toggle() }).AddArgument($mic)
  $script:pressJob = @{ ps = $ps; handle = $ps.BeginInvoke() }
  return 'toggle'
}

# A real click on the mic button; $false when something else is on top of it.
function Click-Mic($mic, $window) {
  $r = $mic.Current.BoundingRectangle
  $pt = New-Object JarvisWin.Mouse+POINT
  $pt.X = [int]($r.X + $r.Width / 2)
  $pt.Y = [int]($r.Y + $r.Height / 2)
  $owner = 0
  [JarvisWin.Mouse]::GetWindowThreadProcessId([JarvisWin.Mouse]::WindowFromPoint($pt), [ref]$owner) | Out-Null
  if (-not $r.IsEmpty -and $owner -eq $window.Current.ProcessId) {
    $old = New-Object JarvisWin.Mouse+POINT
    [JarvisWin.Mouse]::GetCursorPos([ref]$old) | Out-Null
    [JarvisWin.Mouse]::SetCursorPos($pt.X, $pt.Y) | Out-Null
    [JarvisWin.Mouse]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
    [JarvisWin.Mouse]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 30
    [JarvisWin.Mouse]::SetCursorPos($old.X, $old.Y) | Out-Null
    return $true
  }
  return $false
}

# Waits up to $seconds for the mic button to read as on ($true) or off ($false).
function Wait-Mic($mic, [bool]$on, [double]$seconds) {
  $until = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $until) {
    if ((($mic.Current.Name -eq 'Stop dictation') -eq $on)) { return $true }
    Start-Sleep -Milliseconds 50
  }
  return $false
}

# Returns $true when it handled the request through Claude's own microphone button.
function Invoke-ClaudeVoice {
  $w = Find-ClaudeWindow
  if ($null -eq $w) { Write-Log 'claude voice: no Claude window with a message box'; return $false }
  $mic = Find-InClaude $w 'Button' @('Press and hold to record', 'Stop dictation')
  $prompt = Find-InClaude $w 'Edit' @('Prompt')
  if ($null -eq $mic -or $null -eq $prompt) { Write-Log 'claude voice: mic button or message box not found'; return $false }
  $toggle = $mic.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern)
  $value = $prompt.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)

  $before = $value.Current.Value
  Set-State 'listening'
  $pressedAt = Get-Date
  Start-Sleep -Milliseconds 150
  $how = if ($mic.Current.Name -ne 'Stop dictation') { Press-Mic $mic $w } else { 'already on' }
  if (-not (Wait-Mic $mic $true 5)) {
    Write-Log "claude voice: mic did not switch on ($how)"
    [console]::Beep(440, 160)
    return $true
  }
  Write-Log "claude voice: mic on by $how in $([int]((Get-Date) - $pressedAt).TotalMilliseconds) ms"
  # the chime means: talk now
  [console]::Beep(880, 90); [console]::Beep(1320, 110)

  $start = Get-Date
  $lastActivity = $null
  $lastText = $before
  $maxLevel = 0
  while ($true) {
    Start-Sleep -Milliseconds 250
    $lvl = Get-MicLevel
    if ($lvl -gt $maxLevel) { $maxLevel = $lvl }
    Set-State 'listening' $lvl
    $text = try { $value.Current.Value } catch { $lastText }
    if ($text -ne $lastText -or $lvl -ge $LOUD) {
      if ($null -eq $lastActivity) { Write-Log 'claude voice: hearing you' }
      $lastActivity = Get-Date
      $lastText = $text
    }
    $elapsed = ((Get-Date) - $start).TotalSeconds
    if ($null -ne $lastActivity -and ((Get-Date) - $lastActivity).TotalSeconds -ge $QUIET_SECONDS) { break }
    if ($null -eq $lastActivity -and $elapsed -ge $NOTHING_SAID_SECONDS) { break }
    if ($elapsed -ge $MAX_SECONDS) { break }
    # the owner switched the mic off by hand: stop waiting
    if ($mic.Current.Name -ne 'Stop dictation') { break }
  }
  if ($mic.Current.Name -eq 'Stop dictation') {
    $how = Press-Mic $mic $w
    $null = Wait-Mic $mic $false 5
  }
  # give the dictation a moment to put its last words in the box
  Start-Sleep -Milliseconds 1200
  $final = $value.Current.Value
  Write-Log "claude voice: max level $maxLevel, box '$final'"

  if ([string]::IsNullOrWhiteSpace($final) -or $final -eq $before) {
    [console]::Beep(440, 160)
    return $true
  }
  if ($final.Trim() -match '^(never ?mind|cancel)\.?$') {
    $value.SetValue('')
    [console]::Beep(440, 160)
    return $true
  }
  # Enter in the message box sends it (or queues it while Claude is mid-reply); tested 2026-12-11.
  $prompt.SetFocus()
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Set-State 'sending'
  [console]::Beep(1320, 90); [console]::Beep(880, 110)
  Write-Log 'claude voice: sent'
  Start-Sleep -Milliseconds 900
  return $true
}

# "Jarvis" as the offline recognizer tends to mishear it.
$WakePattern = '(?:jarvis|jarvis''s|jarvi|javis|jervis|jarvas|jarvus|jarves|jar vis|jarbis|garvis)'
# Real "Jarvis" scored 0.92-0.95 in tests; other speech that slipped through scored 0.67-0.91.
# 0.85 let in false wakes at 0.86-0.89 (2026-12-13), so the owner asked for stricter.
# Raised to 0.93 the same day: a sound-alike woke it at 0.91, while his real "Jarvis" scores 0.95.
$MIN_CONFIDENCE = 0.93
# "Jarvis" only counts at the start of what is said: other speech must have ended at least this
# many seconds before it, so "I'm building a Jarvis" mid-sentence doesn't wake him (owner, 2026-12-13).
$PAUSE_BEFORE = 0.5

# Starts the wake engine listening continuously; recognitions arrive as queued events.
Register-ObjectEvent -InputObject $wake -EventName SpeechRecognized -SourceIdentifier JarvisHeard | Out-Null
Register-ObjectEvent -InputObject $wake -EventName RecognizeCompleted -SourceIdentifier JarvisStopped | Out-Null
Register-ObjectEvent -InputObject $wake -EventName SpeechRecognitionRejected -SourceIdentifier JarvisRejected | Out-Null
$wake.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
Write-Log "listener started ($(if ($online) { 'online' } else { 'offline' }) recognizer)"

# ---- Speaking the replies ----
# The Jarvis mod writes ~\.claude\jarvis\say.json ({id, t, text, voice}) when a reply is done; this
# listener speaks it. Sound from programs the Claude app starts never reached the speakers on this
# PC (2026-12-12), while this listener's own sound does. Empty text means "stop talking".
$sayFile = Join-Path $root 'say.json'
# The Python setup.ps1 found (config.json next to this folder's parent); plain python otherwise.
$PYTHON = 'python'
try {
  $config = Get-Content (Join-Path $root 'config.json') -Raw -ErrorAction Stop | ConvertFrom-Json
  if ($config.python) { $PYTHON = $config.python }
} catch {}
$SPEAK = Join-Path $PSScriptRoot 'speak.py'
# Windows' own voice runs as its own program too, so nothing speaks inside this listener.
$WINDOWS_VOICE = "[Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; `$s=New-Object System.Speech.Synthesis.SpeechSynthesizer; try { `$s.SelectVoice(`$env:JARVIS_VOICE) } catch {}; `$s.Speak([Console]::In.ReadToEnd())"
$script:speaker = $null
$script:speakText = ''
$script:lastSayId = $null
# don't replay what was asked before this listener started
try { $script:lastSayId = (Get-Content $sayFile -Raw -Encoding UTF8 | ConvertFrom-Json).id } catch {}

function Test-Speaking {
  $null -ne $script:speaker -and -not $script:speaker.HasExited
}

function Stop-Speaking {
  if ($null -ne $script:speaker -and -not $script:speaker.HasExited) { try { $script:speaker.Kill() } catch {} }
  $script:speaker = $null
}

# Starts a speaking program with the text on its standard input; it becomes $script:speaker.
function Start-Speaker([string]$exe, [string]$arguments, [string]$text, [string]$voice) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo $exe
  $psi.Arguments = $arguments
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.EnvironmentVariables['JARVIS_VOICE'] = $voice
  $script:speaker = [System.Diagnostics.Process]::Start($psi)
  $bytes = [Text.Encoding]::UTF8.GetBytes($text)
  $script:speaker.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $script:speaker.StandardInput.Close()
}

# Windows' own voice, for when the neural one can't be reached or a system voice was chosen.
function Start-WindowsVoice([string]$text, [string]$voice) {
  if (-not $voice) { $voice = 'Microsoft David Desktop' }
  $script:isWindowsVoice = $true
  Start-Speaker 'powershell.exe' "-NoProfile -Command `"$($WINDOWS_VOICE -replace '"', '\"')`"" $text $voice
}

function Update-Speech {
  if ($null -ne $script:speaker -and $script:speaker.HasExited) {
    if ($script:speaker.ExitCode -ne 0 -and -not $script:isWindowsVoice) {
      Write-Log "speech: neural voice failed (exit $($script:speaker.ExitCode)), using Windows voice"
      Start-WindowsVoice $script:speakText ''
    }
    $script:speaker = $null
  }
  if (-not (Test-Path $sayFile)) { return }
  try { $ask = Get-Content $sayFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch { return }
  if ($null -eq $ask -or $ask.id -eq $script:lastSayId) { return }
  $script:lastSayId = $ask.id
  Stop-Speaking
  if ([string]::IsNullOrWhiteSpace($ask.text)) { Write-Log 'speech: stopped'; return }
  # a request more than a minute old is stale (the listener was busy or restarting)
  if ($ask.t -and ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - [long]$ask.t) -gt 60000) { return }
  $script:speakText = [string]$ask.text
  $voice = if ($ask.voice) { [string]$ask.voice } else { 'en-GB-RyanNeural' }
  if ($voice -notmatch 'Neural') { Start-WindowsVoice $script:speakText $voice; Write-Log 'speech: windows voice'; return }
  try {
    $script:isWindowsVoice = $false
    Start-Speaker $PYTHON "-I `"$SPEAK`" $voice --play" $script:speakText $voice
    Write-Log "speech: speaking $($script:speakText.Length) characters"
  } catch {
    Write-Log "speech: could not start the neural voice ($($_.Exception.Message)), using Windows voice"
    $script:speaker = $null
    Start-WindowsVoice $script:speakText ''
  }
}

$script:heardOther = 0
$script:lastBeat = Get-Date
# Where (in the mic stream) the last non-wake speech ended; see $PAUSE_BEFORE.
$script:lastOtherEnd = [TimeSpan]::Zero
function Note-OtherSpeech($result) {
  if ($null -eq $result -or $null -eq $result.Audio) { return }
  $end = $result.Audio.AudioPosition + $result.Audio.Duration
  if ($end -gt $script:lastOtherEnd) { $script:lastOtherEnd = $end }
}
$peak = 0
while ($true) {
  try {
    # The mic level for the orb: the loudest moment of the last quarter second.
    $level = Get-MicLevel
    if ($level -gt $peak) { $peak = $level }
    $ev = Wait-Event -SourceIdentifier JarvisHeard -Timeout 0.25
    try { Update-Speech } catch { Write-Log "speech error: $($_.Exception.Message)" }
    # Once a minute: proof of life, and whether the mic is hearing anything at all.
    if (((Get-Date) - $script:lastBeat).TotalSeconds -ge 60) {
      Write-Log "alive: heard $($script:heardOther) other phrases in the last minute, mic $($wake.AudioState)"
      $script:heardOther = 0
      $script:lastBeat = Get-Date
    }
    # The wake engine can stop by itself (an audio-device hiccup): say why, and start it again.
    $stopped = Get-Event -SourceIdentifier JarvisStopped -ErrorAction SilentlyContinue
    if ($stopped) {
      $why = $stopped[-1].SourceEventArgs
      $stopped | Remove-Event
      Write-Log "wake engine stopped by itself ($(if ($why.Error) { $why.Error.Message } else { 'no error given' })); restarting"
      try { $wake.SetInputToDefaultAudioDevice() } catch { Write-Log "mic error: $($_.Exception.Message)" }
      $wake.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
    }
    $isSpeaking = Test-Speaking
    Set-State $(if ($isSpeaking) { 'speaking' } else { 'idle' }) $peak
    $peak = 0
    $isTest = Test-Path $trigger
    if ($isTest) {
      Remove-Item $trigger -Force
      Write-Log 'wake: test trigger'
    } else {
      if ($null -eq $ev) { continue }
      Remove-Event -EventIdentifier $ev.EventIdentifier
      $heard = $ev.SourceEventArgs.Result
      if ($null -eq $heard -or (Test-Path $pause)) { continue }
      if ($heard.Grammar.Name -ne 'wake' -and $heard.Confidence -ge 0.3) { $script:heardOther++ }
      foreach ($r in @(Get-Event -SourceIdentifier JarvisRejected -ErrorAction SilentlyContinue)) {
        Note-OtherSpeech $r.SourceEventArgs.Result
        Remove-Event -EventIdentifier $r.EventIdentifier
      }
      if ($heard.Grammar.Name -ne 'wake') { Note-OtherSpeech $heard; continue }
      # Jarvis's own voice can say "Jarvis": no wake while he is talking
      if ($isSpeaking) { continue }
      $conf = [math]::Round($heard.Confidence, 2)
      if ($heard.Confidence -lt $MIN_CONFIDENCE) {
        Write-Log "near miss: '$($heard.Text)' ($conf)"
        Note-OtherSpeech $heard
        continue
      }
      if ($null -ne $heard.Audio) {
        $gap = ($heard.Audio.AudioPosition - $script:lastOtherEnd).TotalSeconds
        # A negative gap means the mic stream restarted (its clock went back to 0): forget the old mark.
        if ($gap -lt 0) {
          $script:lastOtherEnd = [TimeSpan]::Zero
          $gap = $heard.Audio.AudioPosition.TotalSeconds
        }
        if ($gap -lt $PAUSE_BEFORE) {
          Write-Log "ignored mid-sentence: '$($heard.Text)' ($conf, $([math]::Round($gap, 2)) s after other speech)"
          Note-OtherSpeech $heard
          continue
        }
      }
      Write-Log "wake: '$($heard.Text)' ($conf)"
    }
    $rest = ''
    Stop-Speaking

    # First choice: Claude's own microphone button. The wake engine keeps running meanwhile, for the mic level.
    $handled = $false
    try { $handled = Invoke-ClaudeVoice } catch { Write-Log "claude voice error: $($_.Exception.Message)" }
    if ($handled) {
      Get-Event -SourceIdentifier JarvisHeard -ErrorAction SilentlyContinue | Remove-Event
      continue
    }

    # Fallback: hear the request here and hand it to the mod through the inbox.
    # Stop the wake engine while the request is heard.
    $wake.RecognizeAsyncCancel()
    $null = Wait-Event -SourceIdentifier JarvisStopped -Timeout 3
    Get-Event -SourceIdentifier JarvisStopped -ErrorAction SilentlyContinue | Remove-Event
    $wake.SetInputToNull()

    Set-State 'listening'
    [console]::Beep(880, 90); [console]::Beep(1320, 110)
    $text = Get-Request
    # Said in one breath ("Jarvis, do X") and nothing more after the chime: use the rough first words.
    if ([string]::IsNullOrWhiteSpace($text) -and $rest.Split(' ', [StringSplitOptions]::RemoveEmptyEntries).Count -ge 2) {
      $text = $rest
    }

    if ([string]::IsNullOrWhiteSpace($text)) {
      [console]::Beep(440, 160)
      Write-Log 'nothing heard after wake'
    } elseif ($text -match '^(never ?mind|cancel|stop)\.?$') {
      [console]::Beep(440, 160)
    } else {
      $file = Join-Path $inbox ("{0}.txt" -f [DateTime]::UtcNow.Ticks)
      [IO.File]::WriteAllText($file, $text, (New-Object System.Text.UTF8Encoding($false)))
      Set-State 'sending'
      [console]::Beep(1320, 90); [console]::Beep(880, 110)
      Write-Log "sent: $text"
      Start-Sleep -Milliseconds 900
    }

    # Back to listening for the wake word; drop anything heard meanwhile.
    Get-Event -SourceIdentifier JarvisHeard -ErrorAction SilentlyContinue | Remove-Event
    $wake.SetInputToDefaultAudioDevice()
    $wake.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
  } catch {
    Write-Log "error: $($_.Exception.Message)"
    Start-Sleep -Seconds 3
    try {
      $wake.RecognizeAsyncCancel()
      $wake.SetInputToDefaultAudioDevice()
      $wake.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
    } catch {}
  }
}
