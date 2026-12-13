// CLASSIC look (before 2026-12-13).
// The listening orb drawn in the middle of the HUD backdrop, behind the chat text.
// It shows what the wake-word listener (voice/listener.ps1) is doing:
//   idle      - a slow-breathing core; its glow ring grows with the mic level, so you can see it hears sound
//   listening - it heard "Jarvis": the core flares, two rings spin round it and ripples spread out
//   sending   - your words were caught: one bright flash outward
//   speaking  - Jarvis is talking: the core beats in orange and cyan
//   offline   - the listener isn't running: grey, with a broken ring
export type MicState = 'idle' | 'listening' | 'sending' | 'offline'

const CX = 800
const CY = 500

const STYLE = `<style>
.orb-spin{transform-box:fill-box;transform-origin:center;animation:orbspin 3s linear infinite}
.orb-spin2{transform-box:fill-box;transform-origin:center;animation:orbspin 5s linear infinite reverse}
.orb-breathe{transform-box:fill-box;transform-origin:center;animation:orbbreathe 4.5s ease-in-out infinite}
.orb-beat{transform-box:fill-box;transform-origin:center;animation:orbbeat .9s ease-in-out infinite}
.orb-ripple{transform-box:fill-box;transform-origin:center;animation:orbripple 1.8s ease-out infinite}
.orb-ripple2{transform-box:fill-box;transform-origin:center;animation:orbripple 1.8s ease-out infinite .9s}
.orb-flash{transform-box:fill-box;transform-origin:center;animation:orbripple .7s ease-out infinite}
@keyframes orbspin{to{transform:rotate(360deg)}}
@keyframes orbbreathe{0%,100%{transform:scale(.94);opacity:.7}50%{transform:scale(1.04);opacity:1}}
@keyframes orbbeat{0%,100%{transform:scale(.96)}50%{transform:scale(1.1)}}
@keyframes orbripple{0%{transform:scale(1);opacity:.8}100%{transform:scale(2.3);opacity:0}}
</style>`

const DEFS = `<defs>
<radialGradient id="orbcore" cx="50%" cy="45%" r="55%">
<stop offset="0" stop-color="#ffffff"/>
<stop offset=".35" stop-color="#bff4ff"/>
<stop offset=".7" stop-color="#38d6ff" stop-opacity=".55"/>
<stop offset="1" stop-color="#38d6ff" stop-opacity="0"/>
</radialGradient>
<radialGradient id="orbwarm" cx="50%" cy="45%" r="55%">
<stop offset="0" stop-color="#fff6e8"/>
<stop offset=".4" stop-color="#ffb547"/>
<stop offset=".75" stop-color="#38d6ff" stop-opacity=".5"/>
<stop offset="1" stop-color="#38d6ff" stop-opacity="0"/>
</radialGradient>
<radialGradient id="orbdead" cx="50%" cy="50%" r="55%">
<stop offset="0" stop-color="#8d9aa3" stop-opacity=".6"/>
<stop offset="1" stop-color="#8d9aa3" stop-opacity="0"/>
</radialGradient>
</defs>`

// The 24 tick marks round the orb; with a mic level of 0-3, that many quarters of them light up.
function ticks(level: number, color: string): string {
  const lit = Math.round((level / 3) * 24)
  let out = ''
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 - Math.PI / 2
    const x1 = CX + Math.cos(angle) * 124
    const y1 = CY + Math.sin(angle) * 124
    const x2 = CX + Math.cos(angle) * 136
    const y2 = CY + Math.sin(angle) * 136
    const on = i < lit
    out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${on ? color : '#38d6ff'}" stroke-width="${on ? 3 : 1.5}" stroke-opacity="${on ? 0.95 : 0.22}"/>`
  }

  return out
}

function label(text: string, color: string): string {
  return `<text x="${CX}" y="${CY + 178}" text-anchor="middle" font-family="Consolas, monospace" font-size="15" letter-spacing="4" fill="${color}" fill-opacity=".85">${text}</text>`
}

export function orbSvg(mic: MicState, level: number, isSpeaking: boolean): string {
  let body: string
  if (isSpeaking) {
    body = `<circle cx="${CX}" cy="${CY}" r="150" fill="url(#orbwarm)" opacity=".35" class="orb-beat"/>
<circle cx="${CX}" cy="${CY}" r="70" fill="url(#orbwarm)" class="orb-beat"/>
<circle cx="${CX}" cy="${CY}" r="104" fill="none" stroke="#ffb547" stroke-width="2" stroke-dasharray="40 14" class="orb-spin"/>
${ticks(3, '#ffb547')}${label('SPEAKING', '#ffb547')}`
  } else if (mic === 'listening') {
    body = `<circle cx="${CX}" cy="${CY}" r="90" fill="none" stroke="#7fe8ff" stroke-width="2" class="orb-ripple"/>
<circle cx="${CX}" cy="${CY}" r="90" fill="none" stroke="#7fe8ff" stroke-width="2" class="orb-ripple2"/>
<circle cx="${CX}" cy="${CY}" r="160" fill="url(#orbcore)" opacity=".45"/>
<circle cx="${CX}" cy="${CY}" r="78" fill="url(#orbcore)"/>
<circle cx="${CX}" cy="${CY}" r="104" fill="none" stroke="#bff4ff" stroke-width="3" stroke-dasharray="70 20 10 20" class="orb-spin"/>
<circle cx="${CX}" cy="${CY}" r="116" fill="none" stroke="#38d6ff" stroke-width="1.5" stroke-dasharray="4 10" class="orb-spin2"/>
${ticks(3, '#bff4ff')}${label('LISTENING', '#bff4ff')}`
  } else if (mic === 'sending') {
    body = `<circle cx="${CX}" cy="${CY}" r="80" fill="none" stroke="#3ee08f" stroke-width="4" class="orb-flash"/>
<circle cx="${CX}" cy="${CY}" r="74" fill="url(#orbcore)"/>
<circle cx="${CX}" cy="${CY}" r="104" fill="none" stroke="#3ee08f" stroke-width="2.5"/>
${ticks(3, '#3ee08f')}${label('GOT IT', '#3ee08f')}`
  } else if (mic === 'offline') {
    body = `<circle cx="${CX}" cy="${CY}" r="60" fill="url(#orbdead)"/>
<circle cx="${CX}" cy="${CY}" r="104" fill="none" stroke="#8d9aa3" stroke-width="1.5" stroke-dasharray="30 30" stroke-opacity=".6"/>
${label('MIC OFFLINE', '#8d9aa3')}`
  } else {
    // idle: the glow grows with how loud the room is, so you can see the mic is hearing you
    const glow = 52 + level * 10
    body = `<circle cx="${CX}" cy="${CY}" r="${glow * 2}" fill="url(#orbcore)" opacity="${(0.12 + level * 0.08).toFixed(2)}"/>
<circle cx="${CX}" cy="${CY}" r="${glow}" fill="url(#orbcore)" class="orb-breathe"/>
<circle cx="${CX}" cy="${CY}" r="104" fill="none" stroke="#38d6ff" stroke-width="1.5" stroke-opacity=".5" stroke-dasharray="120 30" class="orb-spin2"/>
${ticks(level, '#7fe8ff')}${label('SAY "JARVIS"', '#7fe8ff')}`
  }

  return `${STYLE}${DEFS}<g>${body}</g>`
}

// The HUD scene with the orb added on top of everything else in it.
export function sceneWithOrb(scene: string, mic: MicState, level: number, isSpeaking: boolean): string {
  const at = scene.lastIndexOf('</svg>')

  return `${scene.slice(0, at)}${orbSvg(mic, level, isSpeaking)}${scene.slice(at)}`
}
