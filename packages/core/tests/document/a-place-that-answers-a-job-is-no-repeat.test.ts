import { describe, expect, it } from "vitest";
import { jobsOffered, listAnswersJob, placeAnsweringJob } from "../../src/index.js";
import { designFindings } from "../../src/check.js";
import { readDocument, type Finding, type GraviewDocument } from "../../src/document/index.js";

/**
 * A PLACE THAT ANSWERS A JOB IS NO REPEAT (Graview HQ feature:f-declared-job-drawn-somewhere).
 *
 * Somebody whose app's home is a view of its own adds a place for a job its
 * people come to do ("What's in review?"): the design check called it a
 * column of the stage board drawn again and offered to remove it, and the
 * job was left drawn nowhere. A blocks place listing exactly the job's
 * records is the job's place: the check says nothing of it, and the bar
 * offers it instead of a second entry for the job.
 */
const feature = {
  fields: {
    name: { type: "string", required: true },
    stage: { type: "enum", options: ["considering", "review", "shipped"], required: true, default: "considering" },
  },
  label: "{name}",
  glance: ["stage"],
};
const board = { name: "columns", title: "Stage board", bindings: { feature: { column: "stage" } } };
const inReview = { name: "blocks", on: "feature", title: "In review", options: { blocks: [{ headline: "In review" }, { as: "row", list: "sort(all('feature') where stage == 'review', 'name')" }] } };
const job = { name: "in-review", ask: "What's in review?", kind: "feature", where: "stage == 'review'" };

const base = (more: Record<string, unknown> = {}): GraviewDocument => {
  const read = readDocument({ format: "graview-document", formatVersion: 1, name: "Roadmap", kinds: { feature }, lenses: [board, inReview], ...more });
  if (!read.document) throw new Error(JSON.stringify(read.findings));
  return read.document;
};
const repeats = (findings: readonly Finding[]) => findings.filter((f) => f.code === "design-repeated-place");

describe("a place that answers a job is no repeat", () => {
  it("says a slice of the board is a repeat while no job asks for it", () => {
    expect(repeats(designFindings(base()))).toHaveLength(1);
  });

  it("raises no design-repeated-place for a place whose list is the job's records", () => {
    expect(repeats(designFindings(base({ purpose: { jobs: [job] } })))).toEqual([]);
  });

  it("still calls it a repeat when the job asks for other records of the kind", () => {
    expect(repeats(designFindings(base({ purpose: { jobs: [{ ...job, where: "stage == 'shipped'" }] } })))).toHaveLength(1);
  });
});

describe("which place answers a job, read by the words", () => {
  it("takes spaces, quote marks, parentheses around the condition and a sort around the list as one spelling", () => {
    for (const list of ["all('feature') where stage == 'review'", 'all("feature")where (stage=="review")', "sort(all('feature') where (stage == 'review'), 'name', 'desc')", "(all('feature') where stage == 'review')"]) expect(listAnswersJob(list, job), list).toBe(true);
  });

  it("does not take another condition, another kind or the whole kind for the job's records", () => {
    for (const list of ["all('feature') where stage == 'shipped'", "all('area') where stage == 'review'", "all('feature')", "all('feature') where stage == 'review' and name != ''"]) expect(listAnswersJob(list, job), list).toBe(false);
    expect(listAnswersJob("all('feature')", { kind: "feature" })).toBe(true);
  });

  it("finds the titled place whose every list is the job's, never one kept off the lists", () => {
    expect(placeAnsweringJob([board, inReview], job)).toBe(inReview);
    expect(placeAnsweringJob([board, { ...inReview, hidden: true }], job)).toBeUndefined();
    const mixed = { ...inReview, options: { blocks: [{ list: "all('feature') where stage == 'review'" }, { list: "all('feature')" }] } };
    expect(placeAnsweringJob([mixed], job)).toBeUndefined();
  });

  it("offers a job its seat's roles hold, and not one a place it is offered answers", () => {
    const owners = { ...job, name: "mine", ask: "What's mine?", where: "stage != 'shipped'", roles: ["owner"] };
    const app = { purpose: { jobs: [job, owners] }, viewItems: [board, inReview] };
    expect(jobsOffered(app, ["owner"]).map((one) => one.name)).toEqual(["mine"]);
    expect(jobsOffered(app, ["viewer"])).toEqual([]);
    // The place answering it kept from this seat: the job is offered after all.
    expect(jobsOffered(app, ["viewer"], (title) => title !== "In review").map((one) => one.name)).toEqual(["in-review"]);
  });
});
