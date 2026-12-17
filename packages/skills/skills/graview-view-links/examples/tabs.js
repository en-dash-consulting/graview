// A home that keeps its own place in the address: which tab shows, which
// offer is open and what was searched are one short string the host keeps
// for the view (`graview.here`) and hands back on every push
// (`props.here`): after the press, after Back and Forward, after a reload
// and from a link somebody copied. The view keeps no copy of it. It draws
// from `props.here` alone, so Back is right with no line of its own.
//
// A tab and an opened offer are steps a person goes Back through: each a
// new entry. What is typed is written in place (`{ replace: true }`), so
// Back leaves the search whole, never a letter at a time.
//
// manifest: {
//   name: "front", title: "Offers", attach: "home", cardinality: "many",
//   reads: { kinds: ["package", "offer"] }
// }

const TABS = [["packages", "Packages"], ["offers", "Offers"]];

// Its place, read: "offers", "offers|offer:7", "offers||work". Anything else,
// whatever somebody typed into the address, is the first tab.
const read = (here) => {
  const [tab, open = "", q = ""] = (here ?? "").split("|");
  return { tab: TABS.some(([id]) => id === tab) ? tab : TABS[0][0], open, q };
};
// And written: ids and a few typed words, never a record's text (512 bytes at
// most). The first tab with nothing open is no place at all: null.
const write = (at) => {
  const said = [at.tab, at.open, at.q.slice(0, 80)].join("|").replace(/\|+$/, "");
  return said === TABS[0][0] ? null : said;
};
const at = () => read(graview.props.here);

graview.on("click", "[role=tab]", (event) => graview.here(write({ tab: event.element.id, open: "", q: "" })));
graview.on("click", "[data-open]", (event) => graview.here(write({ ...at(), open: event.element.getAttribute("data-open") })));
graview.on("click", "#close", () => graview.here(write({ ...at(), open: "" })));
graview.on("input", "#q", (event) => graview.here(write({ ...at(), q: event.value ?? "" }), { replace: true }));

graview.style(`
  .front { display: grid; gap: 12px; padding: 16px; }
  [role=tablist] { display: flex; gap: 4px; border-bottom: 1px solid var(--graview-edge); }
  [role=tab] { padding: 8px 12px; border-bottom: 2px solid transparent; color: var(--graview-ink-muted); }
  [role=tab][aria-selected=true] { border-color: var(--graview-accent); color: var(--graview-ink); }
  .rows { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .rows button { width: 100%; padding: 8px; border-radius: 8px; background: var(--graview-panel); }
  .open { padding: 12px; border: 1px solid var(--graview-edge); border-radius: 12px; }
`);

graview.onProps((props) => {
  const { tab, open, q } = read(props.here);
  const kind = tab === "offers" ? "offer" : "package";
  const rows = props.nodes.filter((node) => node.kind === kind && node.label.toLowerCase().includes(q.toLowerCase()));
  // The open record, if the viewer may still see it: an id in a link somebody copied may be nobody's.
  const shown = props.nodes.find((node) => node.id === open);
  graview.render(graview.html`
    <div class="front">
      <div role="tablist" aria-label="What to show">
        ${TABS.map(([id, title]) => graview.html`<button role="tab" id="${id}" aria-selected="${id === tab ? "true" : "false"}">${title}</button>`)}
      </div>
      <div role="tabpanel" aria-labelledby="${tab}">
        <label>Search <input id="q" type="search" value="${q}"></label>
        ${shown
          ? graview.html`<section class="open" data-key="open">
              <h2>${shown.label}</h2>
              <a data-record="${shown.id}">Its own page</a>
              <button id="close">Close</button>
            </section>`
          : ""}
        <ul class="rows">
          ${rows.map((node) => graview.html`<li data-key="${node.id}"><button data-open="${node.id}" aria-expanded="${node.id === open ? "true" : "false"}">${node.label}</button></li>`)}
        </ul>
        ${rows.length === 0 ? graview.html`<p>Nothing here matches “${q}”.</p>` : ""}
      </div>
    </div>`);
});
