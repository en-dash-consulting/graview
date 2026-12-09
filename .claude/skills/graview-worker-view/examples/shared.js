// An app's shared view script, views/_shared.js: what several views work
// out alike, written once. Every worker view of the app runs it first, in
// its own worker, with the same graview global, so each may call what it
// declares. It draws nothing itself, and it is held to what a view is:
// nothing loaded, nothing exported, and 256 kB of its own.
//
// It reads what the app already declares before working anything out: a
// computed field is on the record (node.hours), and a repeating date's days,
// skips left out, are graview.occurrences(node, "startsAt"): a month back
// to three months ahead of graview.today, past that the rule. A detached
// occurrence (a cover, a moved pickup) is a record of its own.
//
// A view then only draws:
//   graview.onProps(() => graview.render(graview.html`<ul>${
//     onDay(graview.today).map((shift) => graview.html`<li>${whoCovers(shift)}</li>`)}</ul>`));
//
// manifests: each view reads the kinds this script does, e.g.
//   reads: { kinds: ["shift", "person"], edges: ["covers"] }

/** The shifts that fall on a day (YYYY-MM-DD): a repeating one on each of its days, a one-off on its own. */
function onDay(day) {
  return graview.props.nodes.filter(
    (node) => node.kind === "shift" && graview.occurrences(node, "startsAt").some((at) => at.slice(0, 10) === day),
  );
}

/** Who works a shift: whoever covers it, else whoever it is assigned to. */
function whoCovers(shift) {
  const linked = (kind) => graview.props.edges.filter((edge) => edge.kind === kind && edge.from === shift.id).map((edge) => edge.to);
  const [id] = [...linked("covers"), ...linked("assigned")];
  const person = graview.props.nodes.find((node) => node.id === id);
  return person ? person.label : "Nobody yet";
}
