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

function mount(element) {
  const built = appFrom(starter.compiled);
  if (!built.ok) throw new Error(`The Software Factory starter does not build: ${built.findings.map((finding) => finding.message).join("; ")}`);
  return mountOffline(element, {
    app: built.app,
    seed: starter.seed,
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
