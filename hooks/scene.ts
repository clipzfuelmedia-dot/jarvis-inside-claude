// HUD backdrop (restyled 2026-12-13 after a look the owner liked): a dark blue command
// screen with angled panels down both sides and room in the middle for the orb (orb.ts).
// Original art. The previous brain-network scene is in ~/.claude/backups/jarvis-working-2026-12-12.
// Text that changes with the listener (status pill, current task) is drawn by orb.ts.
// Drawn on a 1600x1000 grid. orb.ts lays the parts out so each one pins to its own side of the
// window (left column beside the sidebar, orb in the middle, right column at the right edge),
// so the screen fits any window size.

const CYAN = '#3fd8ff'
const PALE = '#bff4ff'

// An angled-corner panel outline: top-left and bottom-right corners cut off.
function panel(x: number, y: number, w: number, h: number, cut = 14): string {
  return `<path d="M${x + cut} ${y}H${x + w}V${y + h - cut}L${x + w - cut} ${y + h}H${x}V${y + cut}Z" fill="url(#panel)" stroke="${CYAN}" stroke-opacity=".55" stroke-width="1.5"/>`
}

function label(x: number, y: number, text: string, size = 13, opacity = 0.85, weight = 600): string {
  return `<text x="${x}" y="${y}" font-family="Segoe UI, Arial, sans-serif" font-size="${size}" font-weight="${weight}" letter-spacing="2.5" fill="${PALE}" fill-opacity="${opacity}">${text}</text>`
}

const NAV = ['CONVERSATION', 'KNOWLEDGE', 'SYSTEM', 'SETTINGS']
  .map((item, i) => {
    const y = 262 + i * 34
    const dot = i === 0 ? `<circle cx="345" cy="${y - 4}" r="3.5" fill="${CYAN}"/>` : ''
    return `<circle cx="345" cy="${y - 4}" r="6.5" fill="none" stroke="${CYAN}" stroke-opacity="${i === 0 ? 0.9 : 0.5}" stroke-width="1.5"/>${dot}${label(362, y, item, 12, i === 0 ? 0.95 : 0.6)}`
  })
  .join('')

const SKILLS = ['UNDERSTAND', 'REASON', 'CREATE', 'ASSIST']
  .map((item, i) => {
    const y = 296 + i * 21
    return `<rect x="1358" y="${y - 10}" width="11" height="11" rx="2" fill="none" stroke="${CYAN}" stroke-opacity=".7" stroke-width="1.3"/>${label(1380, y, item, 11, 0.75)}`
  })
  .join('')

// Decorative gauges: they drift slowly, like a machine ticking over.
const GAUGES = ['CPU', 'MEMORY', 'NET']
  .map((item, i) => {
    const y = 426 + i * 18
    return `${label(1356, y, item, 10, 0.65)}<rect x="1430" y="${y - 7}" width="112" height="4" rx="2" fill="${CYAN}" fill-opacity=".15"/><rect class="gauge g${i}" x="1430" y="${y - 7}" width="112" height="4" rx="2" fill="${CYAN}"/>`
  })
  .join('')

// Dotted arcs either side of the orb (orb.ts draws it centred at 945,420).
function dots(side: -1 | 1): string {
  let out = ''
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 15; i++) {
      const angle = ((i - 7) / 7) * 0.55
      const r = 248 + row * 14
      const x = 945 + side * Math.cos(angle) * r
      const y = 420 + Math.sin(angle) * r
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.6"/>`
    }
  }
  return out
}

// The scene in parts: shared styles and gradients, the background, and the three columns.
export const PARTS = {
  head: `<style>
.blink{animation:blink 4s ease-in-out infinite}
.gauge{transform-box:fill-box;transform-origin:left center;animation:gauge 9s ease-in-out infinite alternate}
.g0{transform:scaleX(.35)}
.g1{transform:scaleX(.55);animation-duration:13s}
.g2{transform:scaleX(.2);animation-duration:7s}
.drift{animation:drift 24s ease-in-out infinite alternate}
@keyframes blink{0%,100%{opacity:.3}50%{opacity:.9}}
@keyframes gauge{0%{transform:scaleX(.18)}50%{transform:scaleX(.62)}100%{transform:scaleX(.34)}}
@keyframes drift{to{transform:translateY(-8px)}}
</style>
<defs>
<radialGradient id="bg" cx="50%" cy="42%" r="60%">
<stop offset="0" stop-color="#0c3152"/>
<stop offset=".5" stop-color="#05162a"/>
<stop offset="1" stop-color="#020812"/>
</radialGradient>
<linearGradient id="panel" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0b2740" stop-opacity=".85"/>
<stop offset="1" stop-color="#061526" stop-opacity=".85"/>
</linearGradient>
<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
<path d="M40 0H0V40" fill="none" stroke="${CYAN}" stroke-opacity=".035" stroke-width="1"/>
</pattern>
</defs>`,
  bg: `
<rect width="1600" height="1000" fill="url(#bg)"/>
<rect width="1600" height="1000" fill="url(#grid)"/>`,
  left: `<!-- left: title and menu -->
<text x="333" y="170" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="300" letter-spacing="8" fill="#e6fbff">JARVIS</text>
${label(335, 196, 'ASSISTANT', 11, 0.85, 700)}
<path d="M335 210H505L520 196H545" fill="none" stroke="${CYAN}" stroke-opacity=".7" stroke-width="1.5"/>
<path d="M335 215H430" stroke="${CYAN}" stroke-width="3"/>
${NAV}
<path d="M520 300A120 120 0 0 1 520 460" fill="none" stroke="${CYAN}" stroke-opacity=".35" stroke-width="2"/>
<!-- left: current task box, its words drawn by orb.ts -->
${panel(330, 560, 215, 84)}
<circle cx="362" cy="602" r="15" fill="none" stroke="${CYAN}" stroke-width="2.5"/>
${label(390, 592, 'CURRENT TASK', 10, 0.6)}
<g fill="none" stroke="${CYAN}" stroke-opacity=".35" stroke-width="2"><path d="M310 160V120H350"/></g>
<g class="blink" fill="${CYAN}"><rect x="360" y="118" width="34" height="4"/><rect x="400" y="118" width="10" height="4"/></g>
`,
  centre: `
<!-- crosshair above the orb -->
<g stroke="${CYAN}" stroke-opacity=".3" stroke-width="1" fill="none">
<path d="M945 118V180"/>
<circle cx="945" cy="184" r="4"/>
</g>
<g class="drift" fill="${CYAN}" fill-opacity=".45">${dots(-1)}${dots(1)}</g>
`,
  right: `<!-- right: status pill frame, its words drawn by orb.ts -->
<path d="M1375 126H1560V160H1355Z" fill="url(#panel)" stroke="${CYAN}" stroke-opacity=".6" stroke-width="1.5"/>
<!-- right: assistant card -->
${panel(1340, 172, 220, 200)}
${label(1356, 198, 'ASSISTANT', 10, 0.6)}
<circle cx="1375" cy="236" r="18" fill="#0a2a48" stroke="${CYAN}" stroke-opacity=".8" stroke-width="1.5"/>
<path d="M1375 229L1368 241H1382Z" fill="none" stroke="${PALE}" stroke-opacity=".7"/>
<g fill="${PALE}"><circle cx="1375" cy="229" r="3"/><circle cx="1368" cy="241" r="3"/><circle cx="1382" cy="241" r="3"/></g>
<text x="1404" y="238" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="300" letter-spacing="4" fill="#e6fbff">JARVIS</text>
${label(1404, 256, 'Your AI companion', 9, 0.6, 400)}
<path d="M1356 274H1544" stroke="${CYAN}" stroke-opacity=".25"/>
${SKILLS}
<!-- right: system gauges -->
${panel(1340, 382, 220, 92)}
${label(1356, 404, 'SYSTEM', 10, 0.6)}
${GAUGES}
<g fill="none" stroke="${CYAN}" stroke-opacity=".35" stroke-width="2"><path d="M1530 740H1570V700"/></g>
`,
}
