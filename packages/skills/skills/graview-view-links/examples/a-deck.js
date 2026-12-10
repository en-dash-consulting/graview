// A deck: one slide per task, presented full screen on its place. While
// it is presented the host shows one `data-slide` at a time; the view is
// told where the deck stands on every push (`props.deck`: presenting,
// slide from 0, slides) and draws a line that follows it under the slides,
// seen by everyone. After Leave the place is drawn in the page, Present over it, and
// every slide would be shown one under the other: this view draws a
// thumbnail grid instead, and a thumbnail opens the deck on its slide
// (`graview.present(index)`; `graview.present(false)` leaves).
//
// manifest: {
//   name: "deck", title: "The deck", attach: "task", cardinality: "many",
//   present: true
// }

graview.style(`
  .slide { box-sizing: border-box; min-height: 100vh; display: grid; align-content: center; gap: 16px; padding: 48px; }
  .slide h2 { margin: 0; font: 600 3rem/1.1 var(--graview-font-display); color: var(--graview-ink); }
  .notes { margin: 0; padding: 12px 48px; color: var(--graview-ink-muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; padding: 12px; }
  .grid button { aspect-ratio: 16 / 9; padding: 12px; font: inherit; text-align: left; cursor: pointer;
                 border: 1px solid var(--graview-edge); border-radius: 8px; background: var(--graview-panel); color: var(--graview-ink); }
`);

// A thumbnail opens the deck on its slide.
graview.on("click", "[data-thumb]", (event) => graview.present(Number(event.element.getAttribute("data-thumb"))));

graview.onProps((props) => {
  const tasks = props.nodes.filter((node) => node.kind === "task");
  // No deck said: drawn somewhere that does not present (a draft, a preview). Draw the slides.
  const deck = props.deck ?? { presenting: true, slide: 0, slides: tasks.length };
  if (!deck.presenting) {
    graview.render(graview.html`<div class="grid">${tasks.map(
      (task, index) => graview.html`<button type="button" data-thumb="${index}" data-key="t-${task.id}">${index + 1}. ${task.label}</button>`,
    )}</div>`);
    return;
  }
  const shown = tasks[deck.slide];
  graview.render(graview.html`<div>
    ${tasks.map((task) => graview.html`<section class="slide" data-slide data-key="s-${task.id}"><h2>${task.label}</h2><p>${task.status ?? ""}</p></section>`)}
    <p class="notes" data-key="notes">${shown ? `Notes: ${shown.label}, slide ${deck.slide + 1} of ${deck.slides}.` : ""}</p>
  </div>`);
});
