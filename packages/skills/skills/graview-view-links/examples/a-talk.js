// A talk several people present together (Graview HQ
// feature:f-present-lead-and-follow). The host does the together part; the
// view only names what it needs:
//
// - `data-slide="name"` names a slide. Someone presenting may press Lead,
//   and the others Follow: their deck moves with the lead's keys. A
//   follower's deck finds the lead's slide by its name, so a follower whose
//   role hides some slides counts them differently and still lands on the
//   same one; on a slide their deck does not have, they hold where they are
//   and are told the lead is on a slide not shown to them. Nothing of that
//   slide reaches them: each person's deck is drawn from what they may see.
//   Name a slide by a record's id exactly (here a task's) or by a fixed
//   name the manifest lists (`slides: ["opening", …]`), never by a
//   record's own words or a running number. An unnamed deck is followed by
//   its slide number.
// - `data-build` marks a build step: each is unseen, its room kept, until
//   the arrow keys step to it; the next key after the last goes on to the
//   next slide, and going back shows the slide before whole. Where some
//   people may not see some records, each slide is shown whole and a key
//   steps a slide.
// - `data-notes` holds the speaker notes: drawn nowhere in the view, shown
//   in the presenter view a deck opens in a second window, beside the next
//   slide, a timer (the lead's, for everybody), and the pace against
//   planned minutes. They are in every viewer's page all the same: nothing
//   the audience may not read.
// - `data-minutes` on a slide plans its minutes; the presenter view says
//   whether the talk is ahead, behind or on pace.
//
// Anybody with edit access may take the lead over; a viewer may follow.
//
// manifest: {
//   name: "talk", title: "Our talk", attach: "task", cardinality: "many",
//   present: true
// }

graview.style(`
  .slide { box-sizing: border-box; min-height: 100vh; display: grid; align-content: center; gap: 16px; padding: 48px; }
  .slide h2 { margin: 0; font: 600 3rem/1.1 var(--graview-font-display); color: var(--graview-ink); }
`);

graview.onProps((props) => {
  const tasks = props.nodes.filter((node) => node.kind === "task");
  graview.render(graview.html`<div>
    <section class="slide" data-slide="opening" data-minutes="2" data-key="opening">
      <h2>Where we are</h2>
      <p data-build data-key="b1">${tasks.length} tasks in all.</p>
      <p data-build data-key="b2">${tasks.filter((task) => task.status === "done").length} done.</p>
      <aside data-notes data-key="n">Welcome everyone. Two numbers, then one slide a task.</aside>
    </section>
    ${tasks.map(
      (task) => graview.html`<section class="slide" data-slide="${task.id}" data-minutes="1" data-key="${task.id}">
        <h2>${task.label}</h2>
        <p>${task.status ?? ""}</p>
        <aside data-notes>Say who has it, and when it is due.</aside>
      </section>`,
    )}
  </div>`);
});
