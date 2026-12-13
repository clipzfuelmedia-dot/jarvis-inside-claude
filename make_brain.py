"""Builds the Jarvis backdrop: a brain-shaped node network (Obsidian-graph style) with
signals running along its links, in the HUD's cyan. Writes hooks/scene.ts."""
import math, random, sys

random.seed(7)
W, H = 800, 600          # brain drawing box
CX, CY = 400, 290

def radius(t):
    # side-view brain: wide top dome, flatter underside, frontal lobe bulge, small bumps (gyri)
    rx, ry = 330, 215
    base = 1 / math.sqrt((math.cos(t) / rx) ** 2 + (math.sin(t) / ry) ** 2)
    bump = 1 + 0.035 * math.sin(9 * t) + 0.02 * math.sin(17 * t + 1)
    base *= 1 - 0.14 * max(0.0, math.sin(t)) ** 1.5      # flatter underside, smoothly
    base *= 1 + 0.05 * max(0.0, -math.cos(t)) ** 3        # fuller frontal lobe (left)
    return base * bump

def inside(x, y, margin=0.93):
    t = math.atan2(y - CY, x - CX)
    return math.hypot(x - CX, y - CY) < radius(t) * margin

# outline
outline = []
for i in range(181):
    t = 2 * math.pi * i / 180
    r = radius(t)
    outline.append((CX + r * math.cos(t), CY + r * math.sin(t)))
outline_d = "M" + " L".join(f"{x:.0f} {y:.0f}" for x, y in outline) + "Z"

# cerebellum + stem (back = right side, low)
cereb = (CX + 215, CY + 175, 95, 55)
stem_d = f"M{CX+120} {CY+170} C{CX+120} {CY+230} {CX+105} {CY+265} {CX+90} {CY+300}"

# nodes: spaced random points inside brain + cerebellum
nodes = []
tries = 0
while len(nodes) < 120 and tries < 20000:
    tries += 1
    x, y = random.uniform(40, 760), random.uniform(40, 560)
    ok = inside(x, y) or ((x - cereb[0]) / cereb[2]) ** 2 + ((y - cereb[1]) / cereb[3]) ** 2 < 0.8
    if ok and all(math.hypot(x - a, y - b) > 38 for a, b, _ in nodes):
        nodes.append((x, y, random.random()))

# links: each node to its 3 nearest
edges = set()
for i, (x, y, _) in enumerate(nodes):
    near = sorted(range(len(nodes)), key=lambda j: math.hypot(nodes[j][0] - x, nodes[j][1] - y))[1:4]
    for j in near:
        edges.add((min(i, j), max(i, j)))
edges = sorted(edges)
edge_d = "".join(f"M{nodes[a][0]:.0f} {nodes[a][1]:.0f}L{nodes[b][0]:.0f} {nodes[b][1]:.0f}" for a, b in edges)

# signals on a subset of links
signals = random.sample(edges, 34)
sig = []
for k, (a, b) in enumerate(signals):
    if random.random() < 0.5:
        a, b = b, a
    dur = random.choice([3, 4, 5, 6])
    delay = round(random.uniform(0, 6), 1)
    color = "#ffb547" if k % 9 == 0 else "#bff4ff"
    sig.append(f'<path class="sig" d="M{nodes[a][0]:.0f} {nodes[a][1]:.0f}L{nodes[b][0]:.0f} {nodes[b][1]:.0f}" pathLength="100" stroke="{color}" style="animation-duration:{dur}s;animation-delay:{delay}s"/>')

circles = []
for x, y, r in nodes:
    if r > 0.88:
        circles.append(f'<circle class="hub p{int(r*100)%4}" cx="{x:.0f}" cy="{y:.0f}" r="5.5"/>')
    else:
        circles.append(f'<circle class="n p{int(r*100)%4}" cx="{x:.0f}" cy="{y:.0f}" r="{2 + r * 1.6:.1f}"/>')

# a few labels like an Obsidian graph, kept as small bars (no fonts allowed)
bars = []
for x, y, r in random.sample(nodes, 10):
    bars.append(f'<rect x="{x+8:.0f}" y="{y-2:.0f}" width="{18+int(r*30)}" height="3" rx="1.5"/>')

brain = f'''<svg x="560" y="0" width="1040" height="1000" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMid meet">
<g class="float">
<path d="{outline_d}" fill="url(#glow)" stroke="#38d6ff" stroke-opacity=".35" stroke-width="2"/>
<ellipse cx="{cereb[0]}" cy="{cereb[1]}" rx="{cereb[2]}" ry="{cereb[3]}" fill="url(#glow)" stroke="#38d6ff" stroke-opacity=".3" stroke-width="1.5"/>
<path d="{stem_d}" fill="none" stroke="#38d6ff" stroke-opacity=".3" stroke-width="10" stroke-linecap="round"/>
<path d="M{CX-260} {CY-40} C{CX-120} {CY-10} {CX+40} {CY+10} {CX+230} {CY+80}" fill="none" stroke="#38d6ff" stroke-opacity=".22" stroke-width="2" stroke-dasharray="6 6"/>
<path d="{edge_d}" fill="none" stroke="#38d6ff" stroke-opacity=".22" stroke-width="1"/>
<g fill="none" stroke-width="2.5" stroke-linecap="round">
{chr(10).join(sig)}
</g>
<g fill="#7fe8ff">
{chr(10).join(circles)}
</g>
<g fill="#38d6ff" fill-opacity=".3">
{chr(10).join(bars)}
</g>
<rect class="scan" x="0" y="0" width="{W}" height="40" fill="url(#scan)"/>
</g>
</svg>'''

scene = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
<style>
.sig{{stroke-dasharray:8 92;stroke-dashoffset:100;opacity:0;animation-name:fire;animation-timing-function:linear;animation-iteration-count:infinite}}
.n{{opacity:.6}}
.hub{{fill:#e6fbff;opacity:.85}}
.p0{{animation:pulse 5s ease-in-out infinite}}
.p1{{animation:pulse 6.5s ease-in-out infinite 1.2s}}
.p2{{animation:pulse 7.5s ease-in-out infinite 2.6s}}
.p3{{animation:pulse 9s ease-in-out infinite 4s}}
.float{{animation:float 16s ease-in-out infinite alternate}}
.scan{{animation:scan 9s linear infinite}}
.drift{{animation:drift 30s ease-in-out infinite alternate}}
.blink{{animation:blink 4s ease-in-out infinite}}
@keyframes fire{{0%{{stroke-dashoffset:100;opacity:0}}10%{{opacity:.9}}70%{{opacity:.9}}100%{{stroke-dashoffset:0;opacity:0}}}}
@keyframes pulse{{0%,100%{{opacity:.45}}50%{{opacity:1}}}}
@keyframes float{{to{{transform:translateY(-14px)}}}}
@keyframes scan{{0%{{transform:translateY(-40px);opacity:0}}10%{{opacity:1}}90%{{opacity:1}}100%{{transform:translateY({H}px);opacity:0}}}}
@keyframes drift{{to{{transform:translateY(-40px)}}}}
@keyframes blink{{0%,100%{{opacity:.25}}50%{{opacity:.7}}}}
</style>
<defs>
<radialGradient id="bg" cx="70%" cy="50%" r="85%">
<stop offset="0" stop-color="#0b2233"/>
<stop offset=".55" stop-color="#06111c"/>
<stop offset="1" stop-color="#02070d"/>
</radialGradient>
<radialGradient id="glow" cx="50%" cy="45%" r="60%">
<stop offset="0" stop-color="#38d6ff" stop-opacity=".12"/>
<stop offset="1" stop-color="#38d6ff" stop-opacity=".02"/>
</radialGradient>
<linearGradient id="scan" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#38d6ff" stop-opacity="0"/>
<stop offset=".5" stop-color="#38d6ff" stop-opacity=".08"/>
<stop offset="1" stop-color="#38d6ff" stop-opacity="0"/>
</linearGradient>
<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
<path d="M40 0H0V40" fill="none" stroke="#38d6ff" stroke-opacity=".05" stroke-width="1"/>
</pattern>
</defs>
<rect width="1600" height="1000" fill="url(#bg)"/>
<rect width="1600" height="1000" fill="url(#grid)"/>
<!-- corner brackets -->
<g fill="none" stroke="#38d6ff" stroke-opacity=".35" stroke-width="2">
<path d="M30 90V30H90"/>
<path d="M1510 30H1570V90"/>
<path d="M30 910V970H90"/>
<path d="M1510 970H1570V910"/>
</g>
<g class="blink" fill="#38d6ff">
<rect x="104" y="27" width="46" height="6"/>
<rect x="160" y="27" width="14" height="6"/>
</g>
<!-- brain network -->
{brain}
<!-- drifting specks -->
<g class="drift" fill="#7fe8ff">
<circle cx="220" cy="640" r="1.6" opacity=".5"/>
<circle cx="420" cy="820" r="1.2" opacity=".4"/>
<circle cx="760" cy="900" r="1.8" opacity=".35"/>
<circle cx="120" cy="300" r="1.4" opacity=".35"/>
<circle cx="600" cy="80" r="1.2" opacity=".3"/>
</g>
<g fill="#38d6ff" fill-opacity=".25">
<rect x="36" y="300" width="18" height="2"/>
<rect x="36" y="320" width="10" height="2"/>
<rect x="36" y="340" width="24" height="2"/>
<rect x="36" y="360" width="10" height="2"/>
<rect x="36" y="380" width="18" height="2"/>
</g>
</svg>'''

out = sys.argv[1]
with open(out, "w", encoding="utf-8") as f:
    f.write("// HUD backdrop: a brain-shaped node network, Obsidian-graph style, with signals\n")
    f.write("// running along its links. Generated by make_brain.py; original art.\n")
    f.write("export const SCENE = `" + scene + "`\n")
with open(out.replace("scene.ts", "..\\scene-preview.svg") if False else sys.argv[2], "w", encoding="utf-8") as f:
    f.write(scene)
print(len(nodes), "nodes", len(edges), "links", len(scene), "chars")
