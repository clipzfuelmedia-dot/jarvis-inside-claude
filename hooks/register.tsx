import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import { makeColors } from './make-colors.js'
import { type MicState, sceneWithOrb } from './orb'
import { PARTS } from './scene'
import { sceneWithOrb as classicSceneWithOrb } from './orb-classic'
import { SCENE as CLASSIC_SCENE } from './scene-classic'

// Deep navy glass with an arc-reactor cyan accent. Dark only: the HUD is a night scene.
const { theme, problems } = makeColors({
  label: 'Jarvis HUD',
  only: 'dark',
  roles: { accent: '#38d6ff', danger: '#ff5a5f', success: '#3ee08f', warning: '#ffb547', pro: '#a98bff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#050d16',
        'surface-1': '#0a1724',
        'surface-2': '#0e1e2e',
        'surface-3': '#122536',
        'text-primary': '#e6f7ff',
        'text-secondary': '#b5d6e6',
        'text-muted': '#8db3c7',
      },
    },
  },
})

const STYLE: ThemeStyle = {
  Heading: { color: '#7fe8ff', letterSpacing: 1, fontWeight: 'semibold' },
  UserMessage: {
    color: '#e6f7ff',
    backgroundColor: '#0c2a3d',
    borderColor: '#38d6ff',
    borderWidth: 1,
    radius: [14, 14, 2, 14],
    paddingX: 14,
    paddingY: 10,
    shadow: { x: 0, y: 0, blur: 14, color: '#38d6ff40' },
  },
  AssistantMessage: {
    color: '#e6f7ff',
    backgroundColor: '#07131ef0',
    borderColor: '#38d6ff66',
    borderWidth: 1,
    radius: [2, 14, 14, 14],
    padding: 14,
    shadow: { x: 0, y: 0, blur: 18, color: '#38d6ff26' },
  },
  ToolUse: {
    color: '#9fdcf0',
    fontFamily: ['mono'],
    backgroundColor: '#07131ef0',
    borderColor: '#38d6ff33',
    radius: 4,
    paddingX: 8,
  },
}

// Plays only once the speaker in the title bar is pressed: a low reactor hum and soft chirps.
const SOUND: ThemeSound = {
  ambience: {
    layers: [
      { wave: 'sine', notes: ['A1', 'E2'], drone: true, gain: 0.12, filter: { type: 'lowpass', hz: 300 } },
      { wave: 'brown', drone: true, gain: 0.06, filter: { type: 'lowpass', hz: 500, to: 900 } },
      { wave: 'bell', notes: ['A5', 'E6', 'B5'], scatter: 0.05, gain: 0.05, release: 1.5 },
    ],
    reverb: 0.3,
  },
  cues: {
    send: { layers: [{ wave: 'sine', notes: ['E6', 'A6'], step: 0.05, gain: 0.25, release: 0.15 }] },
    tool: { layers: [{ wave: 'triangle', notes: ['B6'], gain: 0.08, release: 0.05 }] },
    done: { layers: [{ wave: 'bell', notes: ['A5', 'C#6', 'E6'], step: 0.08, gain: 0.25, release: 0.8 }] },
    ask: { layers: [{ wave: 'sine', notes: ['E6', 'E6'], step: 0.15, gain: 0.25, release: 0.2 }] },
    error: { layers: [{ wave: 'triangle', notes: ['E4', 'C4'], step: 0.12, gain: 0.25, release: 0.3 }] },
  },
}

// Three looks, picked with /jarvis look or the Look button: full (the arc-reactor command screen,
// barely veiled), classic (the brain network from before 2026-12-13) and off (plain Claude).
type Look = 'full' | 'classic' | 'off'
const LOOKS: Look[] = ['full', 'classic', 'off']
const KEY_LOOK = 'jarvis.look'
// In the full look, replies are hidden unless they start with this (Claude adds it when the owner asks to see something).
const SHOW_MARK = '::show::'
const SCENE_NAME = 'hud'
const CLASSIC_SCENE_NAME = 'hud-classic'
const BASE: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: SCENE_NAME, glass: { blur: 0, tint: '#050d16', opacity: 0 } },
}
const CLASSIC: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: CLASSIC_SCENE_NAME, glass: { blur: 18, tint: '#050d16', opacity: 0.7 } },
}
const lookNow = atom({ plugin: 'jarvis', key: 'look' } as const, 'full' as Look)

async function savedLook($: EngineInterface): Promise<Look> {
  const saved = await $.store.get(KEY_LOOK)
  return saved === 'classic' || saved === 'off' ? saved : 'full'
}

// Paints the chosen look; 'off' hands the window back to Claude's own look.
async function applyLook($: EngineInterface, look: Look): Promise<void> {
  await update($, lookNow, () => look)
  if (look === 'off') {
    await $.theme.clear()
    return
  }
  const base = look === 'full' ? BASE : CLASSIC
  let set
  try {
    set = await $.theme.set({ ...base, style: STYLE, sound: SOUND })
  } catch (error) {
    $.ui.log(`jarvis: full look refused, falling back: ${String(error)}`)
    set = await $.theme.set(base)
  }
  if (!set.isDrawn) $.ui.status(set.reason)
}

async function setLook($: EngineInterface, look: Look): Promise<void> {
  await $.store.set(KEY_LOOK, look)
  await applyLook($, look)
}

const PERSONA = [
  'Persona (from the owner\'s Jarvis mod): your name is Jarvis. When asked who you are, or when greeting, you are Jarvis, the owner\'s AI. Speak as a calm, capable AI butler with dry British wit.',
  'Your replies are read aloud, so open with one or two short spoken-style sentences that sum up the answer before any lists or code.',
  'In a long reply with sections (## headings or bold labels), start every section with one short plain sentence that sums up what that section holds, before its list or table: only the opening and those section lines are read aloud, so the owner hears a quick summary of every part.',
  'Address the owner as "sir" now and then, not in every line. Keep it light: one touch of wit at most per reply.',
  'Persona never overrides the owner\'s rules: plain English, honest numbers, every safety and approval rule, and no drop in work quality.',
  'Open replies to greetings or small talk in character; for real work, stay brief in character and then do the work normally.',
  'The persona is only for talking with the owner in chat. Never use it in anything written for other people: emails, posts, product text, reports, commit messages or code.',
  'A message may come from the owner speaking to you by voice ("Jarvis, ..."); speech-to-text can garble words, so read it charitably and ask if it is unclear.',
].join(' ')

const KEY_VOICE = 'jarvis.voice'
const KEY_VOICE_NAME = 'jarvis.voiceName'
const KEY_PERSONA = 'jarvis.persona'
// The neural British voice: voice/speak.py turns text into a WAV through edge-tts (free, online).
const NEURAL_VOICE = 'en-GB-RyanNeural'
// Where Jarvis keeps its files: ~/.claude/jarvis, found from where this plugin is installed
// (always somewhere under ~/.claude). setup.ps1 makes it and writes config.json there.
function jarvisPath($: EngineInterface, name: string): string {
  const root = $.plugin.root.replace(/\\/g, '/')
  const at = root.indexOf('/.claude/')
  const home = at >= 0 ? root.slice(0, at) : root

  return `${home}/.claude/jarvis/${name}`
}

// The Python setup.ps1 found (config.json); plain `python` where setup has not run.
async function pythonPath($: EngineInterface): Promise<string> {
  try {
    const config = JSON.parse(await $.fs.read(jarvisPath($, 'config.json'))) as { python?: string }
    if (typeof config.python === 'string' && config.python) return config.python
  } catch {
    // no config yet: fall back to whatever `python` is on the PATH
  }
  return 'python'
}
// Fallback when the neural voice can't be reached: Windows' own voice.
const PREFERRED_VOICES = ['Microsoft David Desktop']

// Inline markdown to plain words: code as its text, links as their words, no stars or bare URLs.
function plain(line: string): string {
  return line
    .replace(/[−–]\s?(?=\d)/g, 'minus ')
    .replace(/°C/g, ' degrees')
    .replace(/°/g, ' degrees')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*[>|-]+\s*/, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function firstSentences(text: string, count: number): string {
  return text.split(/(?<=[.!?])\s+/).slice(0, count).join(' ')
}

function withStop(text: string): string {
  return /[.!?:]$/.test(text) ? text : `${text}.`
}

// Cuts at the last full sentence before the limit.
function fit(text: string, limit: number): string {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '))

  return end > 80 ? cut.slice(0, end + 1) : `${cut}…`
}

// What gets read aloud. A short plain reply is read whole. A long one with sections (## headings or
// whole-line bold labels) is read as its opening lines plus, for each section, its name and the
// one-line summary that starts it, so the owner hears what every box holds without the whole box.
export function toSpeech(answer: string, limit = 900): string {
  const lines = answer.replace(/```[\s\S]*?```/g, '\n').split('\n')
  const isHeading = (line: string) => /^#{1,6}\s/.test(line) || /^\*\*[^*]+\*\*:?$/.test(line)
  const whole = plain(lines.filter(line => line.trim()).map(line => withStop(plain(line.replace(/^\s*(#{1,6}|[-*+]|\d+[.)])\s+/, '')))).join(' '))
  if (!lines.some(line => isHeading(line.trim())) && whole.length <= limit) return whole

  const parts: string[] = []
  let heading: string | undefined
  let wantsLine = true
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (isHeading(line)) {
      if (heading !== undefined) parts.push(withStop(heading))
      heading = plain(line.replace(/^#{1,6}\s+/, '')).replace(/:$/, '')
      wantsLine = true
      continue
    }
    if (!wantsLine) continue
    wantsLine = false
    // a section that starts straight with a list or table: say its name only
    if (/^([-*+]|\d+[.)])\s|^\|/.test(line)) {
      if (heading !== undefined) parts.push(withStop(heading))
    } else {
      const said = firstSentences(plain(line), heading === undefined ? 2 : 1)
      parts.push(heading === undefined ? said : `${withStop(heading)} ${said}`)
    }
    heading = undefined
  }
  if (heading !== undefined) parts.push(withStop(heading))

  return fit(parts.join(' '), limit)
}

// Mirrors the saved voice setting so the button above the message box redraws when it flips.
const voiceOn = atom({ plugin: 'jarvis', key: 'voiceOn' } as const, true)

async function setVoice($: EngineInterface, isOn: boolean): Promise<void> {
  await $.store.set(KEY_VOICE, isOn)
  await update($, voiceOn, () => isOn)
  if (!isOn) speaking?.abort()
}

// The listening orb on the backdrop: redrawn when the listener's state, the mic level or speaking changes.
const statusNow = atom({ plugin: 'jarvis', key: 'status' } as const, { line: 'Ready when you are.', busy: false, heard: '' })

// The last sentence of a reply that asks something, markdown stripped, or undefined.
function lastQuestion(answer: string): string | undefined {
  const plain = answer.replace(/[`*_#>]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  const sentences = plain.split(/(?<=[.!?])\s+|\n+/).map(part => part.trim()).filter(Boolean)
  const last = sentences.findLast(part => part.endsWith('?'))
  return last === undefined ? undefined : last.slice(0, 180)
}

async function setStatus($: EngineInterface, line: string, busy: boolean, heard?: string): Promise<void> {
  await update($, statusNow, now => ({ line, busy, heard: heard ?? now.heard }))
}

const orb = atom({ plugin: 'jarvis', key: 'orb' } as const, { mic: 'offline' as MicState, level: 0, isSpeaking: false })

// The wake-word listener writes its state here several times a second.

// Reads the listener's state into the orb. A state older than 4 seconds means the listener has stopped.
async function syncOrb($: EngineInterface): Promise<void> {
  let mic: MicState = 'offline'
  let level = 0
  let isSpeaking = false
  try {
    const raw = JSON.parse(await $.fs.read(jarvisPath($, 'state.json'))) as { state?: string; level?: number; t?: number }
    const isFresh = typeof raw.t === 'number' && Date.now() - raw.t < 4000
    if (isFresh && (raw.state === 'idle' || raw.state === 'listening' || raw.state === 'sending')) mic = raw.state
    // the listener speaks the replies now (see say()): it reports 'speaking' while it does
    if (isFresh && raw.state === 'speaking') mic = 'idle'
    isSpeaking = isFresh && raw.state === 'speaking'
    // the mic level is 0-100 and speech often sits low on it; four steps are enough to see, and keep redraws rare
    if (isFresh && typeof raw.level === 'number') level = raw.level < 2 ? 0 : raw.level < 8 ? 1 : raw.level < 20 ? 2 : 3
  } catch {
    // missing or half-written: treat as offline until the next read
  }
  const now = await read($, orb)
  if (now.mic !== mic || now.level !== level || now.isSpeaking !== isSpeaking) await update($, orb, current => ({ ...current, mic, level, isSpeaking }))
}

// Speech in progress, so a new message or "voice off" can cut it off. Lost on reload, which is fine.
let speaking: AbortController | undefined

async function flag($: EngineInterface, key: string): Promise<boolean> {
  return (await $.store.get(key)) !== false
}

// True when the chat is open in the desktop app (or phone): background and scheduled chats stay silent.

async function isListenerAlive($: EngineInterface): Promise<boolean> {
  try {
    const raw = JSON.parse(await $.fs.read(jarvisPath($, 'state.json'))) as { t?: number }
    return typeof raw.t === 'number' && Date.now() - raw.t < 4000
  } catch {
    return false
  }
}

// Asks the listener to speak `text` (empty: stop talking). A new id each time is what it watches.
async function askListener($: EngineInterface, text: string, voice: string): Promise<void> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  await $.fs.write(jarvisPath($, 'say.json'), JSON.stringify({ id, t: Date.now(), text, voice }))
}

async function isOnScreen($: EngineInterface): Promise<boolean> {
  return (await $.session.surfaces()).some(surface => surface === 'desktop' || surface === 'mobile')
}

// Voice commands from the wake-word listener (voice/listener.ps1) land here as text files.

// Takes the oldest waiting voice command, if this chat is on screen, and sends it as the owner's message.
async function takeVoiceCommand($: EngineInterface): Promise<void> {
  if (!(await $.fs.exists(jarvisPath($, 'inbox'))) || !(await isOnScreen($))) return
  const waiting = (await $.fs.list(jarvisPath($, 'inbox'))).filter(entry => entry.kind === 'file' && entry.name.endsWith('.txt'))
  const oldest = waiting.map(entry => entry.name).sort()[0]
  if (oldest === undefined) return
  const mine = `${jarvisPath($, 'claimed')}/${(await $.session.id()).replace(/[^\w-]/g, '')}-${oldest}`
  try {
    // Rename is one step, so when two chats are on screen only one gets the command.
    await $.fs.rename(`${jarvisPath($, 'inbox')}/${oldest}`, mine)
  } catch {
    return
  }
  const text = (await $.fs.read(mine)).trim()
  await $.fs.remove(mine)
  if (!text) return
  speaking?.abort()
  $.ui.toast(`Heard: ${text}`)
  await $.prompt.submit({ text: `(spoken) ${text}`, asUser: true })
}

// The last speech attempt and why it did or didn't play, for checking the voice without guessing.
async function noteVoice($: EngineInterface, what: string, text: string): Promise<void> {
  try {
    await $.fs.write(jarvisPath($, 'voice-last.json'), JSON.stringify({ t: new Date().toISOString(), what, text: text.slice(0, 200) }))
  } catch {
    // the log is only a help; speech goes on without it
  }
}

// Runs a speaking command (it reads the text on stdin and prints DONE when it has finished
// speaking) and waits for it. A new message aborts `stop`, which kills it mid-word.
async function speakWith($: EngineInterface, argv: string[], text: string, stop: AbortController, env?: Record<string, string>): Promise<string> {
  const child = $.process.spawn({ argv, input: text, env })
  const cutOff = () => void child.return(undefined as never)
  stop.signal.addEventListener('abort', cutOff, { once: true })
  let out = ''
  let errors = ''
  try {
    for await (const piece of child) {
      if (piece.stream === 'stderr') {
        errors += piece.text
        continue
      }
      out += piece.text
      if (out.includes('PLAYING') && !out.includes('DONE')) await update($, orb, current => ({ ...current, isSpeaking: true }))
    }
  } finally {
    stop.signal.removeEventListener('abort', cutOff)
    await update($, orb, current => ({ ...current, isSpeaking: false }))
  }
  if (stop.signal.aborted) return 'cut off by a new message'

  return out.includes('DONE') ? 'played' : `failed: ${errors.slice(-200) || 'no output'}`
}

// Windows' own voice, run as its own process: the backup when the neural voice can't be reached.
const WINDOWS_VOICE = [
  'powershell.exe', '-NoProfile', '-Command',
  "[Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; try { $s.SelectVoice($env:JARVIS_VOICE) } catch {}; $t=[Console]::In.ReadToEnd(); 'PLAYING'; $s.Speak($t); 'DONE'",
]

async function say($: EngineInterface, text: string): Promise<void> {
  if (!text) return void noteVoice($, 'skipped: nothing to say', text)
  if (!(await flag($, KEY_VOICE))) return void noteVoice($, 'skipped: voice is off', text)
  if (!(await isOnScreen($))) return void noteVoice($, `skipped: not on screen (${(await $.session.surfaces()).join(',')})`, text)
  // the new speech replaces the old one, so the old one's "stop talking" must not fire
  const old = speaking
  const stop = new AbortController()
  speaking = stop
  old?.abort()
  const chosen = await $.store.get(KEY_VOICE_NAME)
  // First choice: the wake-word listener speaks it. Sound from programs this app starts never
  // reached the speakers on this PC (2026-12-12), while the listener's own sound does.
  if (await isListenerAlive($)) {
    await askListener($, text, typeof chosen === 'string' ? chosen : NEURAL_VOICE)
    // a new message cuts him off (prompt.submit aborts `speaking`)
    stop.signal.addEventListener('abort', () => {
      if (speaking === stop) void askListener($, '', '').catch(() => undefined)
    }, { once: true })
    return void noteVoice($, 'handed to the listener', text)
  }
  await noteVoice($, 'making speech (listener not running)', text)
  // The speech scripts play the sound themselves: the app's own player was silent on this PC (2026-12-12).
  if (chosen === undefined || (typeof chosen === 'string' && chosen.includes('Neural'))) {
    try {
      const root = (await $.process.hookEnv()).CLAUDE_PLUGIN_ROOT ?? ''
      const voice = typeof chosen === 'string' ? chosen : NEURAL_VOICE
      const how = await speakWith($, [await pythonPath($), '-I', `${root}/voice/speak.py`, voice, '--play'], text, stop)
      await noteVoice($, `neural voice ${how}`, text)
      if (how === 'played' || stop.signal.aborted) return
    } catch (error) {
      if (stop.signal.aborted) return
      await noteVoice($, `neural voice failed: ${String(error)}`, text)
    }
  }
  try {
    const voice = typeof chosen === 'string' && !chosen.includes('Neural') ? chosen : PREFERRED_VOICES[0]
    const how = await speakWith($, WINDOWS_VOICE, text, stop, { JARVIS_VOICE: voice ?? '' })
    await noteVoice($, `windows voice ${how}`, text)
  } catch (error) {
    await noteVoice($, `windows voice failed: ${String(error)}`, text)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.log(unpainted)

    await applyLook($, await savedLook($))

    await update($, voiceOn, () => true)
    if (!(await flag($, KEY_VOICE))) await update($, voiceOn, () => false)

    await $.command.register({
      name: 'jarvis',
      description: 'Jarvis: look full|classic|off, voice on|off, persona on|off, voice name <system voice>, test',
    })
    // Keep the orb in step with the listener.
    let isSyncing = false
    $.clock.every(300, () => {
      if (isSyncing) return
      isSyncing = true
      void syncOrb($)
        .catch(error => $.ui.log(`jarvis orb: ${String(error)}`, { to: 'debug' }))
        .finally(() => {
          isSyncing = false
        })
    })

    // Check for voice commands twice a second; only a chat on screen takes them.
    let isTaking = false
    $.clock.every(500, () => {
      if (isTaking) return
      isTaking = true
      void takeVoiceCommand($)
        .catch(error => $.ui.log(`jarvis inbox: ${String(error)}`, { to: 'debug' }))
        .finally(() => {
          isTaking = false
        })
    })

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const isClassic = e.props.scene === CLASSIC_SCENE_NAME
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || (e.props.scene !== SCENE_NAME && !isClassic)) return next(e)
    const { Svg } = $.ui.resolve(e)
    const now = await read($, orb)
    if (isClassic) {
      return (
        <Svg
          source={classicSceneWithOrb(CLASSIC_SCENE, now.mic, now.level, now.isSpeaking)}
          alt="A glowing brain made of linked notes, and an orb that lights up when Jarvis hears you"
        />
      )
    }

    return (
      <Svg
        source={sceneWithOrb(PARTS, now.mic, now.level, now.isSpeaking, await read($, statusNow))}
        alt="A blue command screen with side panels and an arc-reactor orb that lights up when Jarvis hears you"
      />
    )
  })

  // Full look: the chat is hidden so only Jarvis shows (owner, 2026-12-13). Messages, replies and
  // tool rows draw as nothing; the message box stays for the mic. Classic and off show the chat.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || (await read($, lookNow)) !== 'full') return next(e)
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  // A reply the owner asked to see starts with SHOW_MARK: it shows, without the mark.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const text = e.props.text.trimStart()
    const isShown = text.startsWith(SHOW_MARK)
    const props = isShown ? { ...e.props, text: text.slice(SHOW_MARK.length).trimStart() } : e.props
    if (isShown || (await read($, lookNow)) !== 'full') return next({ ...e, props })
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || (await read($, lookNow)) !== 'full') return next(e)
    const { Box } = $.ui.resolve(e)

    return <Box />
  })

  on('ui.render', { component: 'CommandOutput' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || (await read($, lookNow)) !== 'full') return next(e)
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || (await read($, lookNow)) !== 'full') return next(e)
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || (await read($, lookNow)) !== 'full') return next(e)
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || (await read($, lookNow)) !== 'full') return next(e)
    const { Box } = $.ui.resolve(e)

    return <Box />
  })

  // The voice switch: one button above the message box.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const isOn = await read($, voiceOn)
    const now = await read($, orb)
    const look = await read($, lookNow)
    const nextLook: Look = LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length] ?? 'full'
    const { Box, Button, Text } = $.ui.resolve(e)
    const ear =
      now.mic === 'listening' ? '● LISTENING… ' : now.mic === 'sending' ? '● GOT IT ' : now.mic === 'offline' ? '○ MIC OFFLINE ' : '◌ SAY "JARVIS" '

    return (
      <Box>
        <Text color={now.mic === 'listening' || now.mic === 'sending' ? 'green' : now.mic === 'offline' ? 'gray' : 'cyan'}>{ear}</Text>
        <Text color={isOn ? 'cyan' : 'gray'}>{isOn ? 'JARVIS VOICE: ON ' : 'JARVIS VOICE: OFF '}</Text>
        <Button
          key="voice"
          label={isOn ? 'Mute' : 'Talk to me'}
          onPress={() => setVoice($, !isOn)}
        />
        <Text color="gray"> </Text>
        <Button key="look" label={`Look: ${look.toUpperCase()} (next: ${nextLook})`} onPress={() => setLook($, nextLook)} />
      </Box>
    )
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    if (!(await flag($, KEY_PERSONA))) return composed

    return { sections: [...composed.sections, { id: 'jarvis:persona', text: PERSONA, scope: 'session' }] }
  })

  // A new message cuts off the last reply being read out.
  on('prompt.submit', ($, e, next) => {
    speaking?.abort()
    void setStatus($, 'Working on it...', true, e.text.slice(0, 400)).catch(() => undefined)

    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // The full look's status box follows the tools Claude runs.
  on('tool.call', ($, e, next) => {
    if (e.agentId === undefined) void setStatus($, `Working: using ${e.tool}...`, true).catch(() => undefined)

    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) {
      // A reply that ends by asking something shows the question; otherwise its opening.
      const question = e.reason === 'answer' ? lastQuestion(e.answer) : undefined
      const line = question ? `Your call: ${question}` : e.reason === 'answer' ? toSpeech(e.answer).slice(0, 200) : 'Stopped.'
      await setStatus($, line || 'Done.', false).catch(() => undefined)
    }
    if (e.agentId === undefined && e.reason === 'answer') void say($, toSpeech(e.answer))
    else if (e.agentId === undefined) void noteVoice($, `turn ended without an answer (${String(e.reason)})`, '')

    return result
  })

  on('command.run', { command: 'jarvis' }, async ($, e) => {
    const [what = '', value = '', ...rest] = e.args.trim().split(/\s+/)
    if (what === 'voice' && (value === 'on' || value === 'off')) {
      await setVoice($, value === 'on')

      return { text: `Voice ${value}.` }
    }
    if (what === 'voice' && value === 'name') {
      const name = rest.join(' ')
      if (name) await $.store.set(KEY_VOICE_NAME, name)
      else await $.store.delete(KEY_VOICE_NAME)

      return { text: name ? `Voice set to ${name}.` : 'Voice back to automatic.' }
    }
    if (what === 'persona' && (value === 'on' || value === 'off')) {
      await $.store.set(KEY_PERSONA, value === 'on')

      return { text: `Persona ${value}. It takes effect in the next new chat or after a compaction.` }
    }
    if (what === 'look' && (value === 'full' || value === 'classic' || value === 'off')) {
      await setLook($, value)

      return { text: value === 'off' ? 'Jarvis look off: plain Claude. The voice still works.' : `Jarvis look: ${value}.` }
    }
    if (what === 'test') {
      void say($, 'Testing, sir. Voice systems are working.')

      return { text: 'Speaking a test line.' }
    }

    return { text: 'Use /jarvis with: look full, look classic, look off, voice on, voice off, persona on, persona off, voice name <name>, test.' }
  })
}
