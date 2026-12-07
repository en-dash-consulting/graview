// THE FLOOR: the Software Factory's home, drawn as the factory it is.
//
// One line, left to right, every piece of it a record: the requests still
// open lie in the hopper as slips, each feature is a crate on the belt
// at the station of its stage (considering, planned, building, shipped),
// the release being drafted is the truck at the dock with the features it
// ships loaded, and the releases already out are the planks of the board
// beside it. The workers the briefs name stand on the floor as robots, a
// brief sent and not yet taken in the hand of the one it is for; each job
// is a console with a light for each of its last runs. Where the workers
// add-on is taken and its leases are handed to this view, a robot stands
// lit at each crate somebody holds.
//
// Below 900 pixels the line is shown half at a time, at a size its crates
// can still be pressed at: from building on to the truck first, and the
// start of the line a press away. Each record is drawn once at any width. The workers are no records of their
// own: each robot is a name the briefs say, standing for that worker. Every crate, slip,
// plank, console and light is a link to its record.
//
// manifest: {
//   name: "floor", attach: "home", cardinality: "many",
//   reads: { kinds: ["request", "feature", "release", "brief", "job", "job-run"],
//            edges: ["became", "ships", "about", "runOf", "dependsOn"] }
// }

// One projection for the whole floor: the line runs along x, shallow, so the floor reads wide; depth along y; height up.
const P = (x, y, z) => [x * 38 - y * 26, x * 11 + y * 15 - (z || 0) * 40];
const n1 = (v) => Math.round(v * 10) / 10;
const pts = (list) => list.map((p) => n1(p[0]) + "," + n1(p[1])).join(" ");
const cut = (text, most) => {
  const s = String(text || "");
  return s.length > most ? s.slice(0, most - 1).trimEnd() + "…" : s;
};

graview.style(`
.fl{display:grid;gap:var(--graview-space-4,16px);color:var(--graview-ink);font-family:var(--graview-font-body);
  --amb:#d99a00;--grn:#1a9f5b;--red:#d6453d;--hand:"Fraunces",Georgia,"Times New Roman",serif}
.fl-stage{position:relative}
.fl-floor{display:block;width:100%;height:auto;max-height:86vh;overflow:visible}
.fl-narrow{display:none}
.fl-turn{justify-self:start;font:inherit;font-weight:600;font-size:.95rem;min-height:40px;padding:0 4px;border:0;background:transparent;color:var(--graview-ink);text-decoration:underline;text-underline-offset:4px;cursor:pointer}
.fl-half.away{display:none}
.co{transition:opacity .6s ease}.co.off{opacity:0}
.co-to:hover .hand,.co-to:focus-visible .hand{text-decoration:underline}
@media (prefers-reduced-motion:reduce){.co{transition:none}}
/* Below 900 pixels: half the line at a time, at a size its crates can be pressed at, the callouts larger; the end of the line first. */
@media (max-width:899px){.fl-whole{display:none}.fl-narrow{display:grid;gap:4px}.fl-half .count{font-size:48px}.fl-half .hand{font-size:23px}}
.fl svg text{font-family:var(--graview-font-body);fill:var(--graview-ink)}
.fl svg .hand{font-family:var(--hand);font-style:italic;font-size:19px;fill:var(--graview-ink-muted)}
.fl svg .count{font-family:var(--graview-font-display,var(--graview-font-body));font-weight:800;font-size:40px;letter-spacing:-.03em}
.fl svg .lbl{font-size:13px;font-weight:700;letter-spacing:.14em;fill:var(--graview-ink-muted)}
.fl svg .tag{font-size:12.5px;font-weight:600}
.sk{fill:none;stroke:var(--graview-ink);stroke-width:1.3;stroke-linejoin:round;stroke-linecap:round}
.ground{fill:color-mix(in srgb,var(--graview-ink) 3%,var(--graview-panel,#fff))}
.grid{fill:none;stroke:var(--graview-ink);stroke-width:.6;opacity:.09}
.t-top{fill:var(--graview-panel,#fff)}.t-l{fill:color-mix(in srgb,var(--graview-ink) 8%,var(--graview-panel,#fff))}.t-r{fill:color-mix(in srgb,var(--graview-ink) 16%,var(--graview-panel,#fff))}
.m-dark .t-top{fill:color-mix(in srgb,var(--graview-ink) 55%,var(--graview-panel,#fff))}.m-dark .t-l{fill:color-mix(in srgb,var(--graview-ink) 72%,var(--graview-panel,#fff))}.m-dark .t-r{fill:color-mix(in srgb,var(--graview-ink) 84%,var(--graview-panel,#fff))}
.m-belt .t-top{fill:color-mix(in srgb,var(--graview-ink) 76%,var(--graview-panel,#fff))}.m-belt .t-l{fill:color-mix(in srgb,var(--graview-ink) 30%,var(--graview-panel,#fff))}.m-belt .t-r{fill:color-mix(in srgb,var(--graview-ink) 42%,var(--graview-panel,#fff))}
.m-acc .t-top{fill:color-mix(in srgb,var(--graview-accent) 40%,var(--graview-panel,#fff))}.m-acc .t-l{fill:color-mix(in srgb,var(--graview-accent) 70%,var(--graview-panel,#fff))}.m-acc .t-r{fill:var(--graview-accent)}
.m-accl .t-top{fill:color-mix(in srgb,var(--graview-accent) 10%,var(--graview-panel,#fff))}.m-accl .t-l{fill:color-mix(in srgb,var(--graview-accent) 22%,var(--graview-panel,#fff))}.m-accl .t-r{fill:color-mix(in srgb,var(--graview-accent) 34%,var(--graview-panel,#fff))}
.m-grn .t-top{fill:color-mix(in srgb,var(--grn) 32%,var(--graview-panel,#fff))}.m-grn .t-l{fill:color-mix(in srgb,var(--grn) 60%,var(--graview-panel,#fff))}.m-grn .t-r{fill:color-mix(in srgb,var(--grn) 82%,var(--graview-panel,#fff))}
.m-amb .t-top{fill:color-mix(in srgb,var(--amb) 40%,var(--graview-panel,#fff))}.m-amb .t-l{fill:color-mix(in srgb,var(--amb) 72%,var(--graview-panel,#fff))}.m-amb .t-r{fill:var(--amb)}
.m-ghost .t-top,.m-ghost .t-l,.m-ghost .t-r{fill:color-mix(in srgb,var(--graview-panel,#fff) 60%,transparent)}.m-ghost .sk{stroke-dasharray:4 4;stroke:var(--graview-ink-muted)}
.m-bot .t-top{fill:var(--graview-panel,#fff)}.m-bot .t-l{fill:color-mix(in srgb,var(--graview-accent) 16%,var(--graview-panel,#fff))}.m-bot .t-r{fill:color-mix(in srgb,var(--graview-accent) 32%,var(--graview-panel,#fff))}
.m-paper .t-top,.m-paper .t-l{fill:var(--graview-panel,#fff)}.m-paper .t-r{fill:color-mix(in srgb,var(--graview-ink) 7%,var(--graview-panel,#fff))}
.flow{fill:none;stroke:var(--graview-panel,#fff);stroke-width:2.4;stroke-dasharray:3 9;stroke-linecap:round;opacity:.8}
.ink{fill:var(--graview-ink)}.paper{fill:var(--graview-panel,#fff)}.acc{fill:var(--graview-accent)}
.red{fill:var(--red)}.grn{fill:var(--grn)}.amb{fill:var(--amb)}.dim{fill:var(--graview-ink-muted)}
.glow{fill:var(--graview-accent);opacity:.3}
.tyre{fill:#1c2130;stroke:var(--graview-ink);stroke-width:1}
.lead{fill:none;stroke:var(--graview-ink-muted);stroke-width:1.2;stroke-dasharray:1 5;stroke-linecap:round}
.fl a{color:inherit;cursor:pointer}
.fl a .lift{transition:transform .18s cubic-bezier(.3,1.6,.5,1)}
.fl a:hover .lift,.fl a:focus-visible .lift{transform:translateY(-6px)}
.tip{opacity:0;pointer-events:none;transition:opacity .15s}
.tip rect{fill:var(--graview-ink)}.fl svg .tip text{fill:var(--graview-panel,#fff);font-size:13px;font-weight:600}
.fl a:hover .tip,.fl a:focus-visible .tip{opacity:1}
.off{opacity:.45}
/* The floor's own motion runs a few seconds and settles: a belt, an arm or a light never moves on and on by itself. */
@media (prefers-reduced-motion:no-preference){
  .flow{animation:fl-flow 1.2s linear 4}
  .arm{animation:fl-arm 1.4s ease-in-out 4 alternate;transform-box:view-box}
  .spark{animation:fl-spark .45s steps(2) 10}
  .bob{animation:fl-bob 1.3s ease-in-out 4 alternate}
  .blink{animation:fl-blink 1.2s steps(2) 4}
  .rumble{animation:fl-bob .24s linear 16 alternate}
  .fresh{animation:fl-drop .8s cubic-bezier(.2,1.3,.4,1) both}
  .leave{animation:fl-leave 3.2s ease-in both}
  .d1{animation-delay:.3s}.d2{animation-delay:.6s}.d3{animation-delay:.9s}.d4{animation-delay:1.2s}.d5{animation-delay:1.5s}
}
@keyframes fl-flow{to{stroke-dashoffset:-12}}
@keyframes fl-arm{from{transform:translateY(0)}to{transform:translateY(9px)}}
@keyframes fl-spark{from{opacity:1}to{opacity:.1}}
@keyframes fl-bob{from{transform:translateY(0)}to{transform:translateY(-2.5px)}}
@keyframes fl-blink{from{opacity:1}to{opacity:.25}}
@keyframes fl-drop{from{opacity:0;transform:translateY(-48px)}to{opacity:1;transform:none}}
@keyframes fl-leave{0%{transform:none}55%{transform:translate(140px,80px);opacity:1}56%{opacity:0}57%{transform:translate(-70px,-40px);opacity:0}100%{transform:none;opacity:1}}

`);

// What changed since the last push, so a crate that has just arrived drops in and a truck that has just left drives off.
let before = null;
// Which half of the line a narrow screen shows: the end (building on to the truck) first.
let half = "end";
graview.on("click", ".fl-turn", (event) => {
  half = event.element.getAttribute("data-half") === "start" ? "start" : "end";
  if (graview.props) draw(graview.props);
});

// A box from (x0,y0,z0) to (x1,y1,z1): its top and two near faces, outlined.
function box(x0, y0, z0, x1, y1, z1, look, extra) {
  const a = P(x0, y1, z1), b = P(x1, y1, z1), c = P(x1, y0, z1), d = P(x0, y0, z1);
  const e = P(x0, y1, z0), f = P(x1, y1, z0), g = P(x1, y0, z0);
  return graview.html`<g class="m-${look || "paper"}">
    <polygon class="t-top" points="${pts([a, b, c, d])}"/>
    <polygon class="t-l" points="${pts([a, b, f, e])}"/>
    <polygon class="t-r" points="${pts([b, c, g, f])}"/>
    <path class="sk" d="M${pts([e, f, g])}M${pts([a, b, c, d, a])}M${pts([a, e])}M${pts([b, f])}M${pts([c, g])}"/>
    ${extra || ""}
  </g>`;
}

function tip(at, words) {
  const said = cut(words, 40);
  const w = 7 * said.length + 18;
  return graview.html`<g class="tip"><rect x="${n1(at[0] - w / 2)}" y="${n1(at[1] - 32)}" width="${n1(w)}" height="22" rx="4"/><text x="${n1(at[0])}" y="${n1(at[1] - 17)}" text-anchor="middle">${said}</text></g>`;
}

// A record drawn as something on the floor: a link to it, lifted on hover, its name in a tip.
function thing(node, drawn, top, said, fresh, delay) {
  return graview.html`<a data-record="${node.id}" data-key="${node.id}" aria-label="${said}"><g class="${fresh ? "fresh" : ""}${delay ? " d" + delay : ""}"><g class="lift">${drawn}</g></g>${tip(top, node.label)}</a>`;
}

function crate(node, x, y, z, look, fresh, said, delay) {
  const s = 0.32;
  const mark = look === "grn"
    ? (() => { const p = P(x, y + s, z + 0.3); return graview.html`<path class="sk" style="stroke:var(--graview-panel,#fff);stroke-width:2.2" d="M${n1(p[0] - 6)} ${n1(p[1])}l4 5l8 -9"/>`; })()
    : look === "acc" ? (() => { const p = P(x - s, y, z + 0.6), q = P(x + s, y, z + 0.6); return graview.html`<path class="sk" d="M${pts([p, q])}"/>`; })() : "";
  return thing(node, box(x - s, y - s, z, x + s, y + s, z + 0.6, look, mark), P(x, y, z + 0.6), said, fresh, delay);
}

function robot(x, y, lit, holding, key, name) {
  const body = box(x - 0.26, y - 0.26, 0.1, x + 0.26, y + 0.26, 0.75, "bot");
  const head = box(x - 0.21, y - 0.21, 0.8, x + 0.21, y + 0.21, 1.15, "bot");
  const e1 = P(x - 0.06, y + 0.21, 1), e2 = P(x + 0.1, y + 0.21, 1), e3 = P(x + 0.21, y + 0.06, 1);
  const a0 = P(x, y, 1.15), a1 = P(x, y, 1.5), sh = P(x, y, 0);
  return graview.html`<g data-key="${key}">
    <ellipse class="ink" opacity=".14" cx="${n1(sh[0])}" cy="${n1(sh[1] + 2)}" rx="18" ry="9"/>
    <g class="${lit ? "bob" : ""}">${body}${head}
      <circle class="${lit ? "acc" : "dim"}" cx="${n1(e1[0])}" cy="${n1(e1[1])}" r="2.6"/><circle class="${lit ? "acc" : "dim"}" cx="${n1(e2[0])}" cy="${n1(e2[1])}" r="2.6"/><circle class="${lit ? "acc" : "dim"}" cx="${n1(e3[0])}" cy="${n1(e3[1])}" r="2.2"/>
      <path class="sk" d="M${pts([a0, a1])}"/><circle class="${lit ? "acc blink" : "paper"}" stroke="currentColor" cx="${n1(a1[0])}" cy="${n1(a1[1])}" r="3.4"/>
      ${holding || ""}
    </g>
    <text class="tag" x="${n1(sh[0])}" y="${n1(sh[1] + 24)}" text-anchor="middle">${cut(name, 16)}</text>
  </g>`;
}

// A callout above a station: how many, and what they are, in the floor's own hand. None at all is said by none: it fades out, and in again with its count.
// Where it has a list, the callout is the way to it, narrowed: a target as large as its words, for a crate too small to press on a phone.
const lastSaid = new Map();
function callout(key, x, y, z, count, words, list) {
  const p = P(x, y, z);
  // Fading out, it keeps saying what it said last, never a zero.
  if (count) lastSaid.set(key, [count, words]);
  const [shownCount, shownWords] = count ? [count, words] : lastSaid.get(key) ?? [count, words];
  const said = graview.html`<text class="count" x="${n1(p[0])}" y="${n1(p[1])}" text-anchor="middle">${String(shownCount)}</text><text class="hand" x="${n1(p[0])}" y="${n1(p[1] + 22)}" text-anchor="middle">${shownWords}</text>`;
  const inner = count && list ? graview.html`<a class="co-to" data-place="${list.place}" ${list.filter ? graview.html`data-filter="${list.filter}"` : ""} aria-label="${String(count)} ${words}: the list">${said}</a>` : said;
  return graview.html`<g data-key="co-${key}" class="co ${count ? "on" : "off"}" aria-hidden="${count ? "false" : "true"}">${inner}</g>`;
}

function more(x, y, z, left) {
  if (left <= 0) return "";
  const p = P(x, y, z);
  return graview.html`<text class="hand" x="${n1(p[0])}" y="${n1(p[1])}" text-anchor="middle">+${String(left)} more</text>`;
}

function draw(props) {
  const nodes = props.nodes || [];
  const edges = props.edges || [];
  const of = (kind) => nodes.filter((node) => node.kind === kind);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const out = (id, kind) => edges.filter((edge) => edge.kind === kind && edge.from === id).map((edge) => byId.get(edge.to)).filter(Boolean);
  const into = (id, kind) => edges.filter((edge) => edge.kind === kind && edge.to === id).map((edge) => byId.get(edge.from)).filter(Boolean);
  const choice = (node, field) => (props.choices && props.choices[node.kind] && props.choices[node.kind][field] && props.choices[node.kind][field][node[field]]) || node[field] || "";
  const order = { now: 0, next: 1, later: 2 };
  const ranked = (list) => list.slice().sort((a, b) => (order[a.priority] ?? 3) - (order[b.priority] ?? 3) || String(a.label).localeCompare(String(b.label)));

  const requests = of("request");
  const open = ranked(requests.filter((one) => one.status === "open"));
  const features = of("feature");
  const stage = (name) => ranked(features.filter((one) => one.stage === name));
  const releases = of("release").slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const draft = releases.find((one) => one.state === "draft");
  const published = releases.filter((one) => one.state === "published");
  const briefs = of("brief").slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const jobs = of("job");
  const runsOf = (job) => into(job.id, "runOf").sort((a, b) => String(b.ran || "").localeCompare(String(a.ran || "")));
  // The workers add-on's leases, where this view is handed them: a hold not yet lapsed.
  const now = Date.now();
  const leases = of("lease").filter((one) => one.holder && (!one.expiresAt || Date.parse(one.expiresAt) > now));

  // What moved since the last push.
  const mark = (node) => [node.stage, node.status, node.state].join("|");
  const fresh = (node) => before !== null && before.get(node.id) !== mark(node);
  const left = before !== null && published.some((one) => before.get(one.id) !== undefined && before.get(one.id) !== mark(one));
  before = new Map(nodes.map((node) => [node.id, mark(node)]));

  // Each part, with where along the line it stands when it is a record's (so a narrow screen can show half the line and every record once).
  const parts = [];
  const add = (depth, drawn, at) => parts.push({ depth, drawn, at });

  // THE GROUND, ruled in tiles, and the belt the whole line runs on.
  const X0 = -2.4, X1 = 20.2, Y0 = -3, Y1 = 2.5;
  const g0 = P(X0, Y0, 0), g1 = P(X1, Y0, 0), g2 = P(X1, Y1, 0), g3 = P(X0, Y1, 0);
  const rules = [];
  for (let x = X0 + 1; x < X1; x += 1) rules.push(`M${pts([P(x, Y0, 0), P(x, Y1, 0)])}`);
  for (let y = Y0 + 1; y < Y1; y += 1) rules.push(`M${pts([P(X0, y, 0), P(X1, y, 0)])}`);
  const groundMarkup = graview.html`<polygon class="ground" points="${pts([g0, g1, g2, g3])}"/><path class="grid" d="${rules.join("")}"/>`;
  const b0 = P(0.4, 0, 0.5), b1 = P(15.4, 0, 0.5);
  add(-100, box(0.4, -0.45, 0, 15.4, 0.45, 0.5, "belt", graview.html`<path class="flow" d="M${pts([b0, b1])}"/>`));

  // THE HOPPER: the requests still open, as slips lying in it.
  const hx = 1.2;
  add(1.2 - 1.2, box(hx - 0.5, -1.7, 0, hx + 0.5, -0.8, 1.6, "dark"));
  add(1.2 - 1.1, box(hx - 0.85, -2.05, 1.6, hx + 0.85, -0.45, 2.3, "paper"));
  open.slice(0, 5).forEach((one, i) => {
    const x = hx - 0.55 + (i % 3) * 0.55, y = -1.25 + Math.floor(i / 3) * 0.45 - 0.2, z = 2.3 + 0.02 * i;
    const slip = box(x - 0.24, y - 0.18, z, x + 0.24, y + 0.18, z + 0.06, "paper", one.type === "bug" ? (() => { const p = P(x + 0.12, y + 0.05, z + 0.06); return graview.html`<circle class="red" cx="${n1(p[0])}" cy="${n1(p[1])}" r="3.5"/>`; })() : "");
    add(x + y + 1, thing(one, slip, P(x, y, z + 0.1), `${one.label}, ${choice(one, "type")}, open`, fresh(one), 0), x);
  });
  add(50, callout("open", hx - 0.6, -3, 3.9, open.length, open.length === 1 ? "open request" : "open requests", { place: "requests", filter: "status:open" }), hx);

  // THE STATIONS: a crate per feature, at the station of its stage.
  const stations = [
    { stage: "considering", x: 4, look: "ghost", words: "considering", machine: (x) => box(x - 0.8, -2.1, 0, x + 0.8, -1.0, 0.85, "paper") },
    { stage: "planned", x: 7, look: "paper", words: "planned", machine: (x) => graview.html`${box(x - 0.9, -2.2, 0, x - 0.8, -2.1, 2.0, "dark")}${box(x + 0.8, -2.2, 0, x + 0.9, -2.1, 2.0, "dark")}${box(x - 0.9, -2.2, 0.9, x + 0.9, -1.2, 1.0, "paper")}${box(x - 0.9, -2.2, 1.8, x + 0.9, -1.2, 1.9, "paper")}` },
    { stage: "building", x: 10, look: "acc", words: "building", machine: (x, busy) => box(x - 1.1, -2.4, 0, x + 1.1, -1.0, 1.9, "dark", busy ? graview.html`<polygon class="glow blink" points="${pts([P(x - 0.8, -1.0, 1.5), P(x + 0.8, -1.0, 1.5), P(x + 0.8, -1.0, 0.8), P(x - 0.8, -1.0, 0.8)])}"/>` : "") },
    { stage: "shipped", x: 13, look: "grn", words: "on the dock", machine: (x) => box(x - 1.0, -2.0, 0, x + 1.0, -1.0, 0.35, "paper") },
  ];
  for (const station of stations) {
    const here = stage(station.stage);
    // A shipped feature a release lists is on that release's truck or board, not on the dock.
    const shown = station.stage === "shipped" ? here.filter((one) => !releases.some((release) => out(release.id, "ships").some((shipped) => shipped.id === one.id))) : here;
    add(station.x - 2.2, station.machine(station.x, here.length > 0));
    shown.slice(0, 3).forEach((one, i) => {
      const x = station.x - 0.75 + 0.75 * i;
      const said = `${one.label}, ${choice(one, "stage")}${one.priority ? ", " + choice(one, "priority") : ""}`;
      add(x + 0.5, crate(one, x, 0, 0.5, station.look, fresh(one), said, 0), x);
      if (station.stage === "building") {
        const top = P(x, -1.0, 2.2), hand = P(x, 0, 1.45);
        add(x + 0.6, graview.html`<g class="arm d${i}"><path class="sk" style="stroke-width:4" d="M${pts([P(x, -1.2, 1.9), top, hand])}"/><circle class="paper" stroke="currentColor" cx="${n1(top[0])}" cy="${n1(top[1])}" r="4"/><path class="sk spark" style="stroke:var(--amb);stroke-width:2.2" d="M${n1(hand[0] - 9)} ${n1(hand[1] + 4)}l-6 3M${n1(hand[0] + 8)} ${n1(hand[1] + 5)}l7 2M${n1(hand[0])} ${n1(hand[1] + 6)}v7"/></g>`);
      }
    });
    add(60, callout(station.stage, station.x, -3, 2.7, station.stage === "shipped" ? shown.length : here.length, station.words, { place: "features", filter: `stage:${station.stage}` }), station.x);
    add(60, more(station.x + 1.5, 0.9, 1.4, shown.length - 3), station.x);
  }

  // THE DOCK AND THE TRUCK: the release being drafted, loaded with what it ships.
  const tx = 16.6;
  add(tx - 3, box(tx - 1.6, -1.6, 0, tx + 1.8, 1.2, 0.5, "paper"));
  const truck = [];
  truck.push(box(tx - 1.2, -0.7, 0.6, tx + 1.0, 0.7, 2.0, "paper"));
  truck.push(box(tx + 1.05, -0.65, 0.6, tx + 1.75, 0.65, 1.6, "acc"));
  const wheel = (x, y) => { const p = P(x, y, 0.62); return graview.html`<ellipse class="tyre" cx="${n1(p[0])}" cy="${n1(p[1])}" rx="9" ry="6"/>`; };
  // On the truck: what the draft lists that has shipped. What it lists still being built stays at its station until it ships.
  const listed = draft ? out(draft.id, "ships") : [];
  const loaded = listed.filter((one) => one.stage === "shipped");
  const sign = P(tx - 0.1, 0.7, 1.5);
  const truckMarkup = graview.html`<g class="${left ? "leave" : ""}"><g class="${draft ? "rumble" : ""}">${truck}${wheel(tx - 0.8, 0.7)}${wheel(tx + 0.6, 0.7)}${wheel(tx + 1.4, 0.65)}
    ${draft ? graview.html`<text class="tag" x="${n1(sign[0])}" y="${n1(sign[1])}" text-anchor="middle">${cut(draft.label, 14)}</text>` : ""}</g></g>`;
  // No truck without a release being drafted: the dock stands empty.
  if (draft) add(tx + 0.2, thing(draft, truckMarkup, P(tx, 0, 2.1), `${draft.label}, a release being drafted, ${loaded.length} of ${listed.length} ${listed.length === 1 ? "feature" : "features"} loaded`, false, 0), tx);
  loaded.slice(0, 3).forEach((one, i) => {
    const x = tx - 0.8 + 0.6 * i;
    add(tx + 0.3 + i * 0.01, crate(one, x, 0, 2.0, "grn", fresh(one), `${one.label}, shipped, loaded in ${draft.label}`, 0), x);
  });
  add(70, callout("truck", tx - 1.8, -3, 2.4, loaded.length, draft ? `on the truck for ${cut(draft.label, 12)}` : "on the truck"), tx);

  // THE BOARD: the releases already out, newest on top.
  const bx = 19.2, by = -2.2;
  add(bx + by - 1, box(bx - 0.05, by - 0.05, 0, bx + 0.05, by + 0.05, 3.2, "dark"));
  published.slice(0, 5).forEach((one, i) => {
    const z = 2.8 - i * 0.5;
    const plank = box(bx - 0.9, by, z, bx + 0.9, by + 0.12, z + 0.36, "grn");
    const p = P(bx, by + 0.12, z + 0.1);
    const words = graview.html`<text class="tag" x="${n1(p[0])}" y="${n1(p[1])}" text-anchor="middle" style="fill:#ffffff">${cut(one.label, 10)}</text>`;
    add(bx + by + 0.1 * i, thing(one, graview.html`${plank}${words}`, P(bx, by, z + 0.4), `${one.label}, published${one.date ? " " + one.date : ""}`, fresh(one), 0), bx);
  });
  add(70, callout("out", bx, -3, 3.8, published.length, published.length === 1 ? "release out" : "releases out", { place: "releases", filter: "state:published" }), bx);

  // THE WORKERS: everyone the briefs name, each holding a brief still for them.
  const names = [];
  for (const one of briefs) for (const who of [one.to, one.from]) if (who && !names.includes(who)) names.push(who);
  for (const one of leases) if (!names.includes(one.holder)) names.push(one.holder);
  names.slice(0, 6).forEach((name, i) => {
    const held = leases.find((one) => one.holder === name && byId.has(one.resource) && byId.get(one.resource).kind === "feature");
    const crateOf = held ? byId.get(held.resource) : undefined;
    const station = crateOf ? stations.find((one) => one.stage === crateOf.stage) : undefined;
    const x = station ? station.x + 0.6 : 2.6 + 2.8 * i, y = station ? 1.1 : 1.9;
    const waiting = briefs.find((one) => one.to === name && one.state === "sent");
    const hand = P(x + 0.3, y + 0.2, 0.9);
    const holding = waiting ? thing(waiting, graview.html`<g transform="translate(${n1(hand[0])} ${n1(hand[1])})"><rect class="amb" stroke="currentColor" x="-9" y="-7" width="18" height="13" rx="1.5"/><path class="sk" d="M-5 -2h10M-5 2h6"/></g>`, hand, `${waiting.label}, a brief for ${name}, not yet taken`, fresh(waiting), 0) : "";
    add(x + y + 0.5, robot(x, y, Boolean(held) || Boolean(waiting), holding, "worker:" + name, held ? `${name} · holds it` : name), x);
  });

  // THE CONSOLES: each job, a light for each of its last runs.
  jobs.slice(0, 3).forEach((job, i) => {
    const x = -1.9 + i * 1.25, y = 1.75;
    const runs = runsOf(job).slice(0, 4);
    const lights = runs.map((run, k) => {
      const p = P(x + 0.45, y - 0.3 + k * 0.22, 1.05);
      const look = run.outcome === "failed" ? "red" : run.outcome === "held" || run.outcome === "partial" ? "amb" : run.outcome === "nothing-new" ? "dim" : "grn";
      return graview.html`<a data-record="${run.id}" data-key="${run.id}" aria-label="${run.label}, ${choice(run, "outcome")}"><circle class="${look}${k === 0 && job.status === "active" ? " blink" : ""}" stroke="currentColor" cx="${n1(p[0])}" cy="${n1(p[1])}" r="4.2"/>${tip(p, run.label)}</a>`;
    });
    const desk = box(x - 0.45, y - 0.45, 0, x + 0.45, y + 0.45, 1.0, job.status === "paused" ? "paper" : "accl");
    add(x + y, graview.html`<g class="${job.status === "paused" ? "off" : ""}">${thing(job, desk, P(x, y, 1), `${job.label}, ${choice(job, "status")}, ${job.schedule || ""}`, fresh(job), 0)}${lights}</g>`, x);
  });

  add(80, callout("jobs", -0.4, 1.75, 2.3, jobs.length, jobs.length === 1 ? "job, last runs lit" : "jobs, last runs lit", { place: "jobs" }), -0.4);
  parts.sort((a, b) => a.depth - b.depth);
  const box2 = (list, pad) => {
    const xs = list.map((p) => p[0]), ys = list.map((p) => p[1]);
    return [Math.min(...xs) - pad[3], Math.min(...ys) - pad[0], Math.max(...xs) - Math.min(...xs) + pad[1] + pad[3], Math.max(...ys) - Math.min(...ys) + pad[0] + pad[2]].map(n1).join(" ");
  };
  // The whole line, from the top of its tallest callout to the ground's near corner.
  const whole = box2([g0, g1, g2, g3, P(hx - 0.6, -3, 3.9), P(bx, -3, 3.8)], [44, 8, 4, 8]);
  // Half the line each, below 900 pixels: from building on to the truck and the board first, and from the start.
  const SPLIT = 8.7;
  const ends = box2([P(9.6, 1.6, 0), P(X1, Y0, 0), P(X1, Y1 - 0.6, 0), P(10, -3, 2.7), P(bx, -3, 3.8), P(17, 2.2, 0)], [52, 36, 20, 4]);
  const starts = box2([P(X0, Y1 - 0.4, 0), P(X0 + 0.4, Y0, 0), P(hx - 0.6, -3, 3.9), P(8.4, -3, 0), P(8.4, 2.2, 0), P(4, -3, 2.7)], [52, 4, 20, 4]);
  const heldCrates = leases.filter((one) => byId.has(one.resource) && byId.get(one.resource).kind === "feature").length;
  const summary = `The factory floor: ${open.length} open requests in the hopper, ${stage("considering").length} features considering, ${stage("planned").length} planned, ${stage("building").length} building, ${stage("shipped").length} shipped, ${draft ? draft.label + " being loaded" : "no release drafted"}, ${published.length} releases out${heldCrates ? `, ${heldCrates} ${heldCrates === 1 ? "crate" : "crates"} held by a worker` : ""}.`;


  const drawn = (keep) => parts.filter((part) => part.at === undefined || keep(part.at)).map((part) => part.drawn);
  graview.render(graview.html`<div class="fl">
    <svg class="fl-floor fl-whole" viewBox="${whole}" role="group" aria-label="${summary}">${groundMarkup}${drawn(() => true)}</svg>
    <div class="fl-narrow">
      <svg class="fl-floor fl-half${half === "end" ? "" : " away"}" viewBox="${ends}" role="group" aria-label="${summary} From building on to the truck.">${groundMarkup}${drawn((at) => at >= SPLIT)}</svg>
      <svg class="fl-floor fl-half${half === "start" ? "" : " away"}" viewBox="${starts}" role="group" aria-label="${summary} From the start of the line to planned.">${groundMarkup}${drawn((at) => at < SPLIT)}</svg>
      <button type="button" class="fl-turn" data-half="${half === "end" ? "start" : "end"}">${half === "end" ? "← From the start" : "On to the truck →"}</button>
    </div>
  </div>`);
}

graview.onProps(draw);
