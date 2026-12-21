/**
 * THE LARGE APP'S OWN VIEWS: three worker views shaped like the ones a
 * busy factory's headquarters keeps (written here, not copied from one),
 * each in a file of its own beside this one.
 *
 *   the home (`factory-floor.js`): reads eight kinds and nine relations,
 *   every record of them, and draws a floor of the work — a crate for each
 *   open feature at its stage on its line, the workers holding a lease now,
 *   the latest runs, the briefs not yet taken, and counts — with an
 *   animated belt on a line that is working;
 *
 *   the roadmap (`roadmap.js`): every feature and its area, three columns
 *   of eight cards (now, next, later), chips that narrow it to a layer;
 *
 *   the changelog (`changelog.js`): every release with its notes, in a
 *   list the host draws near the screen.
 */
import { readFileSync } from "node:fs";

const source = (name) => readFileSync(new URL(`./views/${name}.js`, import.meta.url), "utf8");

export const HOME_MANIFEST = {
  name: "factory-floor",
  attach: "home",
  cardinality: "many",
  acts: ["raise-request"],
  reads: { kinds: ["brief", "release", "feature", "request", "area", "job", "job-run", "lease"], edges: ["answers", "after", "about", "partOf", "became", "dependsOn", "ships", "runs", "runOf"] },
};
export const ROADMAP_MANIFEST = { name: "roadmap", title: "Roadmap", attach: "feature", cardinality: "many", bleed: true, reads: { kinds: ["feature", "area"], edges: ["partOf"] } };
export const CHANGELOG_MANIFEST = { name: "changelog", title: "Changelog", attach: "release", cardinality: "many", reads: { kinds: ["release"] } };

export const VIEWS = [
  { manifest: HOME_MANIFEST, source: source("factory-floor") },
  { manifest: ROADMAP_MANIFEST, source: source("roadmap") },
  { manifest: CHANGELOG_MANIFEST, source: source("changelog") },
];
