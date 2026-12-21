/* The large app's changelog: every release with its notes, in a list the host draws near the screen (scripts/fixtures/large-app/views.mjs). */
graview.style("ol{list-style:none;margin:0;padding:0}li{padding:14px 0;border-bottom:1px solid var(--graview-edge)}h3{margin:0 0 6px;font-size:1.1rem}p{margin:6px 0;line-height:1.5}");
graview.onProps(function (p) {
  var releases = (p.nodes || []).filter(function (n) { return n.kind === "release" && n.state === "published"; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  var row = function (r) { return graview.html`<li data-key="${r.id}"><h3><a data-record="${r.id}">${r.label}</a></h3>${String(r.notes || "").split("\n\n").slice(0, 3).map(function (said) { return graview.html`<p>${said}</p>`; })}</li>`; };
  graview.render(graview.html`<ol data-window aria-label="Every release">${releases.map(row)}</ol>`);
});
