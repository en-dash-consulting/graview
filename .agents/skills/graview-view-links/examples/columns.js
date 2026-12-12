// A roadmap in columns: Now, Next and Later by an item's `priority`, each
// column marked for the context menu, as a status board's columns are.
//
// A right-click on a column's ground offers "Add an item in Next" (the add
// act, `priority` given) and "Show only Next", the place narrowed as a
// `?filter=priority:next` address narrows it. A right-click on a card in a
// column — an element bound to a record with `data-record` — offers "Move to
// Now" and "Move to Later": every other column the view marks with the same
// field for the same kind, each the act that sets the field (a named step
// to that value, else an act told the value), run as the seat and taken back
// with the page's Take back. A column the seat may not move the card to is
// left out, and a card in no marked column offers no move.
//
// The record's own menu, anywhere, also opens a choice field that has an act
// of its own as one row ("Size ›": Small, Large, the current one marked);
// the field a card's column marks is moved by the rows above instead.
//
// manifest: {
//   name: "roadmap", title: "Roadmap", attach: "item", cardinality: "many"
// }

graview.style(`
  .lanes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 12px; }
  .lane { min-height: 160px; padding: 8px; border: 1px solid var(--graview-edge); border-radius: 8px; }
  .lane h3 { margin: 0 0 8px; font: 600 0.875rem/1.4 var(--graview-font); color: var(--graview-ink-muted); }
  .card { padding: 8px; margin-bottom: 6px; border-radius: 6px; background: var(--graview-panel); color: var(--graview-ink); }
`);

const LANES = [
  ["now", "Now"],
  ["next", "Next"],
  ["later", "Later"],
];

graview.onProps((props) => {
  const items = props.nodes.filter((node) => node.kind === "item");
  graview.render(graview.html`<div class="lanes">${LANES.map(
    ([value, label]) => graview.html`<section class="lane" data-column="priority:${value}" data-column-kind="item" data-column-label="${label}" data-key="${value}">
      <h3>${label}</h3>
      ${items
        .filter((item) => item.priority === value)
        .map((item) => graview.html`<div class="card" data-record="${item.id}" tabindex="0" data-key="i-${item.id}">${item.label}</div>`)}
    </section>`,
  )}</div>`);
});
