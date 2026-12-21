/* The large app's roadmap: every feature and its area, three columns of eight cards (scripts/fixtures/large-app/views.mjs). */
var H = graview.html;
var layer = "all";
var last = null;
var opened = {};
graview.style(
  ".rm{display:grid;gap:40px;padding:0 0 64px}.rm .chips{display:flex;gap:16px;padding:0 20px}.rm .chips button{font:inherit;background:none;border:0;padding:6px 0;cursor:pointer}" +
  ".rm .chips [aria-pressed=true]{text-decoration:underline}.rm .cols{display:grid;gap:36px;padding:0 20px}@media (min-width:980px){.rm .cols{grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}}" +
  ".rm .col{display:grid;gap:12px;align-content:start}.rm .card{display:grid;gap:8px;background:var(--graview-panel);border:1px solid var(--graview-edge);border-radius:18px;padding:18px 20px;transition:transform .15s,box-shadow .15s}" +
  ".rm .card:hover{box-shadow:0 10px 30px -18px var(--graview-accent);transform:translateY(-1px)}.rm .m{font-size:13px;color:var(--graview-ink-muted)}" +
  "@media (max-width:640px){.rm .card{border-radius:0;border-left:0;border-right:0}}",
);
function draw(p) {
  last = p;
  var areas = {};
  var partOf = {};
  (p.nodes || []).forEach(function (n) { if (n.kind === "area") areas[n.id] = n; });
  (p.edges || []).forEach(function (e) { if (e.kind === "partOf") partOf[e.from] = e.to; });
  var open = (p.nodes || []).filter(function (n) { return n.kind === "feature" && n.stage !== "shipped" && (layer === "all" || n.layer === layer); });
  var rank = function (a, b) { return (a.rank || 0) - (b.rank || 0) || String(a.label).localeCompare(String(b.label)); };
  var chip = function (v) { return H`<button type="button" data-layer="${v}" aria-pressed="${layer === v ? "true" : "false"}">${v}</button>`; };
  var card = function (f) {
    var a = areas[partOf[f.id]];
    return H`<a class="card" data-key="${f.id}" data-record="${f.id}"><span class="m">${a ? a.label : ""} · ${f.stage}${f.demand > 0 ? " · " + f.demand + " votes" : ""}</span><b>${f.label}</b>${f.target ? H`<span class="m">${f.target}</span>` : ""}</a>`;
  };
  var columns = ["now", "next", "later"].map(function (c) {
    var list = open.filter(function (f) { return f.priority === c; }).sort(rank);
    return H`<section class="col" data-key="${c}"><h3>${c} <small>${list.length}</small></h3>${list.slice(0, opened[c] ? 999 : 8).map(card)}${list.length > 8 && !opened[c] ? H`<button type="button" data-open="${c}">Show all ${list.length}</button>` : ""}</section>`;
  });
  graview.render(H`<div class="rm"><div class="chips" role="group" aria-label="Show work in">${["all", "framework", "cloud", "both"].map(chip)}</div><div class="cols">${columns}</div></div>`);
}
graview.onProps(draw);
graview.on("click", "[data-layer]", function (e) { layer = e.element.getAttribute("data-layer"); if (last) draw(last); });
graview.on("click", "[data-open]", function (e) { opened[e.element.getAttribute("data-open")] = 1; if (last) draw(last); });
