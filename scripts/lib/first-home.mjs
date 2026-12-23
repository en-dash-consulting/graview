/**
 * A NEAR-FIRST APP'S FIRST HOME (Roadmap f-first-home-leads-with-jobs-not-zeros), for `verify-preview`.
 *
 * Graview Cloud's audit found a near-first app whose home opened on "0 skills, 0 designs, 0 tools…" and then
 * "Nothing right now.". Here, an app of that shape — a studio's skills, designs and tools, and one job it says its
 * people come to do — given the design `composeDesign` proposes, as Cloud gives a new app one; the records it is
 * opened with, one at a time; and what its home must never say.
 */
import { resolve } from "node:path";

export const STUDIO = {
  format: "graview-document",
  formatVersion: 2,
  name: "Studio kit",
  description: "The skills, designs and tools the studio keeps.",
  kinds: {
    skill: { noun: "skill", plural: "skills", fields: { name: { type: "string", required: true }, level: { type: "enum", options: ["learning", "practiced", "taught"] } } },
    design: {
      noun: "design",
      plural: "designs",
      fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["draft", "review", "shipped"] }, due: { type: "date" } },
      edges: { uses: { to: ["tool"], cardinality: "many" }, skill: { to: ["skill"], cardinality: "one" } },
    },
    tool: { noun: "tool", plural: "tools", fields: { name: { type: "string", required: true }, owner: { type: "string" } } },
  },
  acts: { "add-skill": { title: "Add a skill", creates: "skill" }, "add-design": { title: "Add a design", creates: "design" }, "add-tool": { title: "Add a tool", creates: "tool" } },
  purpose: { jobs: [{ name: "in-review", ask: "Which designs are waiting for review?", kind: "design", where: "status == 'review'" }] },
  roles: ["owner"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }] },
};

/** The records the app is opened with, one more each time: a tool, then a skill, then a design waiting for review. */
export const ADDED = [
  { name: "add-tool", args: { name: "Figma" } },
  { name: "add-skill", args: { name: "Type", level: "taught" } },
  { name: "add-design", args: { name: "Poster", status: "review" } },
];

/**
 * HOW MANY RECORDS ARE A FEW: `A_FEW_RECORDS` in `packages/pages/src/page-home.tsx`, which `ADDED` walks up to. The
 * built-in home hides a job with nothing waiting only while it holds one to this many.
 */
export const A_FEW_RECORDS = 3;

/**
 * The studio as written, with no composed home, and a second job no record it is opened with answers — the built-in
 * home's quiet job (Graview HQ feature:f-built-in-home-quiet-jobs-past-a-few-records): left off while the studio holds
 * a few records, said in its quiet line once it holds more.
 */
export const BUILT_IN_STUDIO = {
  ...STUDIO,
  purpose: { jobs: [...STUDIO.purpose.jobs, { name: "shipped", ask: "Which designs have shipped?", kind: "design", where: "status == 'shipped'" }] },
};

/** The record that takes the built-in studio past a few. */
export const PAST_A_FEW = [{ name: "add-tool", args: { name: "Linear" } }];

/** The studio given the design `composeDesign` proposes, applied as `editDocument` applies it. */
export async function composedStudio(repoRoot) {
  const { composeDesign } = await import(resolve(repoRoot, "packages/core/dist/compose.js"));
  const { editDocument } = await import(resolve(repoRoot, "packages/core/dist/document/index.js"));
  const out = editDocument(STUDIO, composeDesign(STUDIO).edits);
  if (!out.ok) throw new Error(`the composed design did not apply: ${JSON.stringify(out.findings)}`);
  return out.document;
}

/** A count of nothing, in figures or in words: "0 skills", "zero designs", "none yet". */
export const ZERO_COUNT = /(?:^|[^\d.,])0\s+\p{L}|\bzero\b|\bnone yet\b/iu;
/** A section that says it holds nothing: "Nothing right now.", "No designs ahead.", "No skills yet". */
export const NOTHING_SAID = /nothing right now|\bno [\p{L} ]{1,40} (?:ahead|yet|right now)\b/iu;

/**
 * In the page: the home's heading — the composed home's headline, or the built-in home's standing — what the whole
 * page says, and each section the home stands: its title and the records listed under it, and every list in it that
 * lists none, by the title over it.
 */
export function readHome() {
  const main = document.querySelector("main") ?? document.body;
  const spec = main.querySelector('[data-graview-spec="home"]');
  const heading = spec?.querySelector(":scope > .graview-spec-headline") ?? main.querySelector("[data-graview-page-title]") ?? main.querySelector('[data-testid="standing"]');
  const sections = [];
  for (const title of spec?.querySelectorAll(":scope > .graview-spec-title, :scope > .graview-spec-headline") ?? []) {
    let next = title.nextElementSibling;
    while (next?.matches('[data-testid="app-subtitle"]')) next = next.nextElementSibling;
    // A list whose rows share their columns stands in a room of its own (`.graview-spec-listing-room`), the listing inside it.
    const listing = next?.matches(".graview-spec-listing") ? next : next?.matches(".graview-spec-listing-room") ? next.querySelector(":scope > .graview-spec-listing") : null;
    // A headline that counts stands over no list of its own; a title always does.
    if (listing || title.matches(".graview-spec-title")) sections.push({ title: title.textContent.trim(), rows: listing ? listing.querySelectorAll("li").length : 0 });
  }
  const built = ["jobs", "kinds", "after-the-jobs"].filter((id) => main.querySelector(`[data-testid="${id}"]`));
  // The built-in home's own parts (f-built-in-home-few-records-no-zeros): its row of kinds, each a chip; a job said with nothing waiting, or drawn over no rows; a picture of a kind with nothing in it.
  const chips = [...main.querySelectorAll('[data-testid="kinds"] li')].map((chip) => chip.innerText.replace(/\s+/g, " ").trim());
  const quietLines = [...main.querySelectorAll('[data-testid="job-quiet"]')].map((line) => line.textContent.replace(/\s+/g, " ").trim());
  const quietJobs = quietLines.length;
  const jobsSection = main.querySelector('[data-testid="jobs"]') !== null;
  const emptyJobs = [...main.querySelectorAll('[data-testid="job"]')].filter((job) => job.querySelectorAll('[data-testid="job-row"]').length === 0).length;
  const emptyPictures = main.querySelectorAll('[data-testid="picture-empty"]').length;
  return { composed: !!spec, heading: heading?.textContent.trim() ?? null, text: main.innerText, sections, built, chips, quietJobs, quietLines, jobsSection, emptyJobs, emptyPictures };
}
