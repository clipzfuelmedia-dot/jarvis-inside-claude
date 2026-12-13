// The listening orb in the middle of the HUD backdrop, behind the chat text, drawn as an
// arc-reactor core inside spinning segmented rings (restyled 2026-12-13). It shows what the
// wake-word listener (voice/listener.ps1) is doing, and so do the status pill (top right), the
// "current task" words (bottom left) and the sound-wave bar under the orb:
//   idle      - slow swirl; the outer ticks light up with the mic level, so you can see it hears sound
//   listening - it heard "Jarvis": brighter, faster rings, ripples, a lively sound wave
//   sending   - your words were caught: a green flash
//   speaking  - Jarvis is talking: the core turns gold and beats
//   offline   - the listener isn't running: grey and still
export type MicState = 'idle' | 'listening' | 'sending' | 'offline'

const CX = 945
const CY = 480
// The reactor is drawn round (CX, CY) and then shrunk and moved to (CX, SHOW_Y), so it fits the
// part of the drawing the owner's screen shows (see scene.ts).
const SHOW_Y = 420
const SHRINK = 0.82
const WAVE_Y = 692

const STYLE = `<style>
.orb-spin{transform-box:fill-box;transform-origin:center;animation:orbspin 40s linear infinite}
.orb-spin-r{transform-box:fill-box;transform-origin:center;animation:orbspin 28s linear infinite reverse}
.orb-swirl{transform-box:fill-box;transform-origin:center;animation:orbspin 14s linear infinite}
.fast .orb-spin{animation-duration:10s}
.fast .orb-spin-r{animation-duration:7s}
.fast .orb-swirl{animation-duration:5s}
.orb-breathe{transform-box:fill-box;transform-origin:center;animation:orbbreathe 5s ease-in-out infinite}
.orb-beat{transform-box:fill-box;transform-origin:center;animation:orbbeat .9s ease-in-out infinite}
.orb-ripple{transform-box:fill-box;transform-origin:center;animation:orbripple 1.8s ease-out infinite}
.orb-ripple2{transform-box:fill-box;transform-origin:center;animation:orbripple 1.8s ease-out infinite .9s}
.wave{transform-box:fill-box;transform-origin:center;animation:wave 1.2s ease-in-out infinite alternate}
.calm .wave{animation-duration:3.2s}
@keyframes orbspin{to{transform:rotate(360deg)}}
@keyframes orbbreathe{0%,100%{transform:scale(.97);opacity:.85}50%{transform:scale(1.02);opacity:1}}
@keyframes orbbeat{0%,100%{transform:scale(.97)}50%{transform:scale(1.06)}}
@keyframes orbripple{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.9);opacity:0}}
@keyframes wave{from{transform:scaleY(.35)}to{transform:scaleY(1)}}
</style>`

// One core gradient per mood: a bright centre fading through the mood's colour into deep blue.
function core(id: string, mid: string, edge: string): string {
  return `<radialGradient id="${id}" cx="50%" cy="50%" r="50%">
<stop offset="0" stop-color="#ffffff"/>
<stop offset=".18" stop-color="${mid}"/>
<stop offset=".6" stop-color="${edge}"/>
<stop offset=".9" stop-color="#04203a"/>
<stop offset="1" stop-color="#04203a" stop-opacity="0"/>
</radialGradient>`
}

const DEFS = `<defs>
${core('orbcyan', '#9ff0ff', '#1593d6')}
${core('orbgold', '#ffe3a1', '#d9861e')}
${core('orbgreen', '#c8ffe0', '#1fae6b')}
<radialGradient id="orbdead" cx="50%" cy="50%" r="50%">
<stop offset="0" stop-color="#8d9aa3" stop-opacity=".5"/>
<stop offset="1" stop-color="#8d9aa3" stop-opacity="0"/>
</radialGradient>
<radialGradient id="orbhalo" cx="50%" cy="50%" r="50%">
<stop offset=".55" stop-color="#3fd8ff" stop-opacity=".22"/>
<stop offset="1" stop-color="#3fd8ff" stop-opacity="0"/>
</radialGradient>
</defs>`

type Mood = { main: string; pale: string; accent: string; fill: string; status: string; task: string; fast: boolean }

const MOODS: Record<MicState | 'speaking', Mood> = {
  idle: { main: '#3fd8ff', pale: '#bff4ff', accent: '#ffc94a', fill: 'orbcyan', status: 'STANDING BY', task: 'Say &quot;Jarvis&quot; to talk', fast: false },
  listening: { main: '#7fe8ff', pale: '#e6fbff', accent: '#ffc94a', fill: 'orbcyan', status: 'LISTENING', task: 'Listening...', fast: true },
  sending: { main: '#3ee08f', pale: '#c8ffe0', accent: '#3ee08f', fill: 'orbgreen', status: 'GOT IT', task: 'Sending your words', fast: true },
  speaking: { main: '#ffb547', pale: '#ffe3a1', accent: '#ffc94a', fill: 'orbgold', status: 'RESPONDING', task: 'Speaking...', fast: false },
  offline: { main: '#8d9aa3', pale: '#b8c2c8', accent: '#8d9aa3', fill: 'orbdead', status: 'MIC OFFLINE', task: 'Wake word is off', fast: false },
}

// The 48 outer ticks; with a mic level of 0-3, that many quarters of them light up.
function ticks(level: number, color: string): string {
  const lit = Math.round((level / 3) * 48)
  let out = ''
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2 - Math.PI / 2
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const on = i < lit
    out += `<line x1="${(CX + cos * 252).toFixed(1)}" y1="${(CY + sin * 252).toFixed(1)}" x2="${(CX + cos * 262).toFixed(1)}" y2="${(CY + sin * 262).toFixed(1)}" stroke="${on ? color : '#3fd8ff'}" stroke-width="${on ? 3 : 1.5}" stroke-opacity="${on ? 0.95 : 0.25}"/>`
  }
  return out
}

// The sound-wave bar under the orb: taller in the middle, flat when offline.
function wave(mood: Mood, isFlat: boolean): string {
  const y = WAVE_Y
  let bars = ''
  for (let i = -12; i <= 12; i++) {
    const height = isFlat ? 2 : 6 + (1 - Math.abs(i) / 13) * 34 * (0.6 + 0.4 * Math.abs(Math.sin(i * 1.7)))
    const delay = ((i + 12) * 0.11).toFixed(2)
    bars += `<rect class="${isFlat ? 'still' : 'wave'}" x="${CX + i * 8 - 1.5}" y="${(y - height / 2).toFixed(1)}" width="3" height="${height.toFixed(1)}" rx="1.5" fill="${mood.main}" style="animation-delay:${delay}s"/>`
  }
  const chevrons = `<path d="M${CX - 120} ${y - 16}L${CX - 132} ${y}L${CX - 120} ${y + 16}M${CX + 120} ${y - 16}L${CX + 132} ${y}L${CX + 120} ${y + 16}" fill="none" stroke="${mood.main}" stroke-opacity=".7" stroke-width="2"/>`
  const dash = `<path d="M${CX - 200} ${y}H${CX - 145}M${CX + 145} ${y}H${CX + 200}" stroke="${mood.main}" stroke-opacity=".5" stroke-width="2" stroke-dasharray="2 6"/>`
  return `${bars}${chevrons}${dash}<text x="${CX}" y="${y + 40}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" letter-spacing="4" fill="${mood.pale}" fill-opacity=".8">${mood.status}</text>`
}

// The words that change in the side panels drawn by scene.ts: the status pill (right) and the current task (left).
function pill(mood: Mood): string {
  return `<circle cx="1380" cy="143" r="4.5" fill="${mood.main}"/>
<text x="1392" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="3" fill="${mood.pale}">${mood.status}</text>`
}

function task(mood: Mood): string {
  return `<circle cx="362" cy="602" r="7" fill="${mood.main}" fill-opacity=".7"/>
<text x="390" y="621" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="600" fill="#e6fbff">${mood.task}</text>`
}

function reactor(mood: Mood, level: number, state: MicState | 'speaking'): string {
  const isOffline = state === 'offline'
  const coreClass = state === 'speaking' ? 'orb-beat' : 'orb-breathe'
  const swirl = isOffline
    ? ''
    : `<g class="orb-swirl" fill="none" stroke="${mood.pale}" stroke-linecap="round">
<path d="M${CX - 92} ${CY + 20}C${CX - 60} ${CY - 70} ${CX + 20} ${CY - 40} ${CX} ${CY}S${CX + 60} ${CY + 70} ${CX + 92} ${CY - 20}" stroke-width="5" stroke-opacity=".7"/>
<path d="M${CX - 80} ${CY + 45}C${CX - 40} ${CY - 30} ${CX + 30} ${CY - 10} ${CX + 10} ${CY + 30}" stroke-width="2" stroke-opacity=".5"/>
<path d="M${CX + 80} ${CY - 45}C${CX + 40} ${CY + 30} ${CX - 30} ${CY + 10} ${CX - 10} ${CY - 30}" stroke-width="2" stroke-opacity=".5"/>
</g>`
  const ripples =
    state === 'listening' || state === 'sending'
      ? `<circle cx="${CX}" cy="${CY}" r="150" fill="none" stroke="${mood.main}" stroke-width="2" class="orb-ripple"/>
<circle cx="${CX}" cy="${CY}" r="150" fill="none" stroke="${mood.main}" stroke-width="2" class="orb-ripple2"/>`
      : ''
  const ringOpacity = isOffline ? 0.35 : 0.85
  const spin = isOffline ? '' : 'orb-spin'
  const spinBack = isOffline ? '' : 'orb-spin-r'
  return `<g class="${mood.fast ? 'fast' : 'calm'}">
<circle cx="${CX}" cy="${CY}" r="330" fill="url(#orbhalo)" opacity="${isOffline ? 0.2 : (0.7 + level * 0.1).toFixed(2)}"/>
${ripples}
<circle cx="${CX}" cy="${CY}" r="240" fill="none" stroke="${mood.main}" stroke-opacity=".35" stroke-width="1.5"/>
${ticks(isOffline ? 0 : level, mood.pale)}
<circle cx="${CX}" cy="${CY}" r="222" fill="none" stroke="${mood.main}" stroke-opacity="${(ringOpacity * 0.5).toFixed(2)}" stroke-width="10" stroke-dasharray="2 7" class="${spinBack}"/>
<circle cx="${CX}" cy="${CY}" r="200" fill="none" stroke="${mood.main}" stroke-opacity="${ringOpacity}" stroke-width="7" stroke-dasharray="70 14 30 14 110 14" class="${spin}"/>
<circle cx="${CX}" cy="${CY}" r="200" fill="none" stroke="${mood.accent}" stroke-opacity="${isOffline ? 0 : 0.9}" stroke-width="7" stroke-dasharray="22 290 14 300" class="${spin}"/>
<circle cx="${CX}" cy="${CY}" r="178" fill="none" stroke="${mood.pale}" stroke-opacity="${(ringOpacity * 0.6).toFixed(2)}" stroke-width="1.5" stroke-dasharray="120 20 4 20" class="${spinBack}"/>
<circle cx="${CX}" cy="${CY}" r="160" fill="none" stroke="${mood.main}" stroke-opacity="${(ringOpacity * 0.5).toFixed(2)}" stroke-width="3"/>
<g class="${coreClass}">
<circle cx="${CX}" cy="${CY}" r="150" fill="url(#${mood.fill})"/>
${swirl}
</g>
<circle cx="${CX}" cy="${CY - 200}" r="5" fill="${mood.pale}" fill-opacity=".9"/>
<circle cx="${CX + 62}" cy="${CY + 190}" r="4" fill="none" stroke="${mood.pale}" stroke-opacity=".8"/>
</g>`
}

// The "what's happening" box, bottom right: what Claude is doing, or the start of its last reply.
export type Status = { line: string; busy: boolean; heard: string }

function wrap(text: string, width: number, maxLines: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > width) {
      lines.push(line)
      line = ''
      if (lines.length === maxLines) break
    }
    line = line ? `${line} ${word}` : word.slice(0, width)
  }
  if (line && lines.length < maxLines) lines.push(line)
  return lines
}

function escapeText(text: string): string {
  return text.replace(/[^\x20-\x7e]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// One of the two boxes bottom right: a title, up to 5 wrapped lines, and an optional blinking dot.
function infoBox(y: number, title: string, text: string, dot?: string): string {
  const x = 1330
  const lines = wrap(escapeText(text), 36, 5)
    .map((line, i) => `<text x="${x + 16}" y="${y + 44 + i * 16}" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" fill="#e6fbff" fill-opacity=".9">${line}</text>`)
    .join('')
  const blink = dot ? `<circle cx="${x + 215}" cy="${y + 20}" r="4" fill="${dot}" class="blink"/>` : ''
  return `<path d="M${x + 14} ${y}H${x + 232}V${y + 116}L${x + 218} ${y + 130}H${x}V${y + 14}Z" fill="#061526" fill-opacity=".9" stroke="#3fd8ff" stroke-opacity=".6" stroke-width="1.5"/>
<text x="${x + 16}" y="${y + 24}" font-family="Segoe UI, Arial, sans-serif" font-size="10" font-weight="600" letter-spacing="2.5" fill="#bff4ff" fill-opacity=".6">${title}</text>${blink}${lines}`
}

// "What's happening" (what Claude is doing, or its question) above "You said" (your last message).
function statusBox(status: Status, mood: Mood): string {
  return infoBox(484, "WHAT'S HAPPENING", status.line, status.busy ? mood.accent : undefined) + infoBox(624, 'YOU SAID', status.heard || 'Nothing yet.')
}

// Room the app's sidebar takes on the left, in screen pixels (the Claude app's is about this wide).
const SIDEBAR = 280

// The whole screen. Each column is its own nested <svg> on the same 1600x1000 grid, all scaled
// alike ("meet"), but pinned to a different place: the left column just right of the sidebar,
// the orb in the middle of the room the sidebar leaves, the right column at the window's right
// edge. A narrow window drops the left column first, then the right one.
export function sceneWithOrb(parts: { head: string; bg: string; left: string; centre: string; right: string }, mic: MicState, level: number, isSpeaking: boolean, status?: Status): string {
  const state = isSpeaking ? 'speaking' : mic
  const mood = MOODS[state]
  const orb = `<g transform="translate(${CX} ${SHOW_Y}) scale(${SHRINK}) translate(${-CX} ${-CY})">${reactor(mood, level, state)}</g>${wave(mood, state === 'offline')}`
  const fit = 'width="100%" height="100%" overflow="visible"'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
<style>@media (max-width: 1000px) {.col-left{display:none}} @media (max-width: 720px) {.col-right{display:none}}</style>
${parts.head}${STYLE}${DEFS}
<svg ${fit} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${parts.bg}</svg>
<svg class="col-left" x="${SIDEBAR}" ${fit} viewBox="290 0 1600 1000" preserveAspectRatio="xMinYMid meet">${parts.left}${task(mood)}</svg>
<svg x="${SIDEBAR / 2}" ${fit} viewBox="${CX - 800} 0 1600 1000" preserveAspectRatio="xMidYMid meet">${parts.centre}${orb}</svg>
<svg class="col-right" ${fit} viewBox="0 0 1600 1000" preserveAspectRatio="xMaxYMid meet">${parts.right}${pill(mood)}${status ? statusBox(status, mood) : ''}</svg>
</svg>`
}
