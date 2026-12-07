/*
 * THE SOFTWARE FACTORY, RUNNING, ON THE LANDING PAGE.
 *
 * The entry `scripts/site-factory.mjs` builds into `docs/site/factory.js`:
 * the offline embed (`@graview/embed/offline`: every face a reader sees, no
 * studio, no model) and the Software Factory starter as it stands in
 * `packages/core/starters/software-factory/`, compiled when the site is
 * built and read back here with `appFrom`, so the page carries no compiler.
 * Its records are the starter's own examples. The page fetches this script
 * only when the section nears the screen, and calls `mount` on its element.
 *
 * Nothing it does leaves the page: the store is in memory, started from the
 * seed, and a reload starts it again.
 */
import { appFrom } from "@graview/core/compiled";
import { mount as mountOffline } from "@graview/embed/offline";
import starter from "graview-site:factory";

const DAY = 86_400_000;

/*
 * The examples' dates moved by the days between the starter's anchor and
 * today, as `graview create` moves them (shiftSeed, in core's template
 * reader, which this page does not carry): a release "last month" stays
 * last month whenever the page is read.
 */
function shifted(seed, document, today = new Date().toISOString().slice(0, 10)) {
  const days = seed.anchor ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seed.anchor}T00:00:00Z`)) / DAY) : 0;
  if (!days) return { nodes: seed.nodes, edges: seed.edges };
  const move = (value, type) => {
    if (typeof value !== "string") return value;
    const at = Date.parse(type === "date" ? `${value}T00:00:00Z` : value);
    if (Number.isNaN(at)) return value;
    const moved = new Date(at + days * DAY).toISOString();
    return type === "date" ? moved.slice(0, 10) : moved;
  };
  const nodes = seed.nodes.map((node) => {
    const out = { ...node };
    for (const [name, spec] of Object.entries(document.kinds[node.kind]?.fields ?? {})) {
      if (!(name in out)) continue;
      if (spec.type === "date" || spec.type === "datetime") out[name] = move(out[name], spec.type);
      else if (spec.type === "list" && spec.of === "date" && Array.isArray(out[name])) out[name] = out[name].map((value) => move(value, "date"));
    }
    return out;
  });
  return { nodes, edges: seed.edges };
}

function mount(element) {
  const built = appFrom(starter.compiled);
  if (!built.ok) throw new Error(`The Software Factory starter does not build: ${built.findings.map((finding) => finding.message).join("; ")}`);
  return mountOffline(element, {
    app: built.app,
    seed: shifted(starter.seed, built.document),
    // At the app's home, as the site's other frames open.
    path: "/",
    // A reader may press any act: it changes only this page's copy, and a reload starts it again.
    principal: { kind: "human", id: "reader", roles: ["editor"] },
    label: built.app.name,
    // The section's own heading is an h2; the app's name is said under it.
    heading: 3,
    scheme: "light",
    // The page serves its own faces; the starter's brand names none.
    fonts: false,
    height: "100%",
  });
}

window.graviewFactory = { mount, starter: starter.stamp };
