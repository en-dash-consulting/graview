/* The large app's home: a floor of the work, read from every record of eight kinds (scripts/fixtures/large-app/views.mjs). */
var H = graview.html;
var LINES = ["framework", "cloud", "ios"];
var STAGES = ["considering", "planned", "building", "deploying", "waiting"];
function G(p) {
  var g = { byId: {}, out: {}, kind: {} };
  (p.nodes || []).forEach(function (n) { g.byId[n.id] = n; (g.kind[n.kind] = g.kind[n.kind] || []).push(n); });
  (p.edges || []).forEach(function (e) { var a = e.from + "|" + e.kind; (g.out[a] = g.out[a] || []).push(e.to); });
  g.K = function (k) { return g.kind[k] || []; };
  g.o = function (id, k) { return (g.out[id + "|" + k] || []).map(function (x) { return g.byId[x]; }).filter(Boolean); };
  return g;
}
function plural(n, w) { return n + " " + (n === 1 ? w : w + "s"); }
graview.style(
  ".fl{display:grid;gap:24px;font-variant-numeric:tabular-nums}.fl h2{margin:0;font-size:clamp(1.6rem,4vw,3rem);line-height:1.05;max-width:22ch}" +
  ".fl .floor{position:relative;max-width:1240px;width:100%;margin:0 auto;aspect-ratio:2.2}.fl .floor>svg{position:absolute;inset:0;width:100%;height:100%}" +
  ".fl .cr{position:absolute;width:3.4%;padding:0;border:0;background:none;transform:translate(-50%,-70%);transition:left 1.6s,top 1.6s;cursor:pointer}" +
  ".fl .cr svg{display:block;width:100%;height:auto;overflow:visible;transition:transform .15s}.fl .cr:hover svg{transform:translateY(-5px)}" +
  ".fl .ft{fill:color-mix(in srgb,var(--graview-accent) 30%,var(--graview-panel))}.fl .fs{fill:color-mix(in srgb,var(--graview-accent) 60%,var(--graview-panel))}.fl .fr{fill:var(--graview-accent)}" +
  ".fl .sk{fill:none;stroke:var(--graview-ink);stroke-width:1.2;opacity:.85}" +
  ".fl .tt{position:absolute;left:50%;bottom:100%;white-space:nowrap;opacity:0;pointer-events:none;background:var(--graview-ink);color:var(--graview-panel);font-size:12px;padding:2px 6px;border-radius:4px}" +
  ".fl .cr:hover .tt{opacity:1}.fl .flow{fill:none;stroke:var(--graview-accent);stroke-width:1.6;stroke-dasharray:2 10;opacity:.7}" +
  "@media (prefers-reduced-motion:no-preference){.fl .run .flow{animation:flflow 2.2s linear infinite}.fl .live .bob{display:inline-block;animation:flbob 2.4s ease-in-out infinite alternate}}" +
  "@keyframes flflow{to{stroke-dashoffset:-24}}@keyframes flbob{from{transform:translateY(0)}to{transform:translateY(-2px)}}" +
  ".fl .tiles{display:none;list-style:none;margin:0;padding:0;gap:16px}.fl .tiles li{border-top:1.5px solid var(--graview-ink);padding-top:8px}" +
  "@media (max-width:899px){.fl .floor{display:none}.fl .tiles{display:grid}}" +
  ".fl .two{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:24px;align-items:start}@media (max-width:860px){.fl .two{grid-template-columns:1fr}}" +
  ".fl .crew,.fl .runs{list-style:none;margin:0;padding:0;border-top:1.5px solid var(--graview-ink)}.fl .crew li,.fl .runs li{padding:10px 0;border-bottom:1px solid var(--graview-edge)}" +
  ".fl .card{display:grid;gap:6px;padding:14px;border:1.5px solid var(--graview-ink);border-radius:10px;background:var(--graview-panel);box-shadow:4px 4px 0 var(--graview-accent);margin-bottom:12px}" +
  ".fl .odo{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.fl .odo b{display:block;font-size:2.4rem}",
);
function box(seed, stage) {
  var h = 10 + (seed % 5), w = 12;
  var top = "M0 " + (-h - 6) + "L" + w + " " + -h + "L0 " + (-h + 6) + "L" + -w + " " + -h + "Z";
  var left = "M" + -w + " " + -h + "L0 " + (-h + 6) + "L0 6L" + -w + " 0Z";
  var right = "M0 " + (-h + 6) + "L" + w + " " + -h + "L" + w + " 0L0 6Z";
  var edge = "M" + -w + " " + -h + "L0 " + (-h - 6) + "L" + w + " " + -h + "L" + w + " 0L0 6L" + -w + " 0Z";
  return H`<svg viewBox="-16 -30 32 40" aria-hidden="true"><path class="ft" d="${top}"/><path class="fs" d="${left}"/><path class="fr" d="${right}"/><path class="sk" d="${edge}"/>${stage === 2 ? H`<path class="sk" d="M-4 -6l3 4l7 -8"/>` : ""}</svg>`;
}
graview.onProps(function (p) {
  var g = G(p);
  var open = g.K("feature").filter(function (f) { return f.stage !== "shipped"; });
  var lineOf = function (f) { var a = g.o(f.id, "partOf")[0]; return a && a.product === "cloud" ? "cloud" : a && a.product === "ios" ? "ios" : "framework"; };
  var held = g.K("lease").filter(function (l) { return l.expiresAt && Date.parse(l.expiresAt) > Date.now(); });
  var crates = [];
  LINES.forEach(function (line, n) {
    STAGES.forEach(function (stage, s) {
      open.filter(function (f) { return f.stage === stage && lineOf(f) === line; }).slice(0, 24).forEach(function (f, j) {
        var left = 6 + s * 19 + (j % 6) * 2.6, top = 18 + n * 28 + Math.floor(j / 6) * 5;
        crates.push(H`<button type="button" class="cr" data-key="${f.id}" data-record="${f.id}" aria-label="${f.label + ", " + stage + " on " + line}" style="${"left:" + left + "%;top:" + top + "%;z-index:" + (100 + j)}">${box(f.id.length + j, s)}<span class="tt">${f.label.slice(0, 60)}</span></button>`);
      });
    });
  });
  var belts = LINES.map(function (line, n) { var y = (22 + n * 28) * 4.4; return H`<g class="${held.length > n ? "run" : ""}"><path class="flow" d="${"M20 " + y + "L980 " + y}"/></g>`; });
  var runs = g.K("job-run").slice().sort(function (a, b) { return String(b.ran).localeCompare(String(a.ran)); }).slice(0, 12);
  var sent = g.K("brief").filter(function (b) { return b.state === "sent"; });
  var shipped = g.K("feature").length - open.length;
  graview.render(H`<div class="fl">
    <h2>${plural(open.length, "piece")} of work open, ${plural(held.length, "worker")} at it, ${plural(sent.length, "brief")} waiting.</h2>
    <div class="floor"><svg viewBox="0 0 1000 440" aria-hidden="true">${belts}</svg>${crates}</div>
    <ul class="tiles">${LINES.map(function (line) { return H`<li data-key="${line}"><h3>${line}</h3><p>${STAGES.map(function (stage) { return stage + " " + open.filter(function (f) { return f.stage === stage && lineOf(f) === line; }).length; }).join(" · ")}</p></li>`; })}</ul>
    <div class="two">
      <section><h3>Waiting on you</h3>${sent.slice(0, 6).map(function (b) { return H`<article class="card" data-key="${b.id}"><h4><a data-record="${b.id}">${b.label}</a></h4><p>${String(b.body || "").slice(0, 160)}</p></article>`; })}</section>
      <section><h3>The crew</h3><ul class="crew">${held.map(function (l) { return H`<li class="live" data-key="${l.id}"><b class="bob">${l.holder}</b> <span>${l.doing || ""}</span></li>`; })}</ul>
        <h3>Latest runs</h3><ul class="runs">${runs.map(function (r) { return H`<li data-key="${r.id}"><a data-record="${r.id}">${r.label}</a> <small>${r.outcome}</small></li>`; })}</ul></section>
    </div>
    <div class="odo"><a data-place="features"><b>${shipped}</b>shipped</a><a data-place="requests"><b>${g.K("request").filter(function (r) { return r.status === "open"; }).length}</b>open requests</a><a data-place="releases"><b>${g.K("release").length}</b>releases</a></div>
  </div>`);
});
