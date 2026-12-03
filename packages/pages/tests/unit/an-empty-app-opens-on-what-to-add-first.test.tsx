// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { composeDesign } from "@graview/core/compose";
import { editDocument, type GraviewDocument } from "@graview/core/document";
import { declaredViews, fetchDeclaredLenses, fetchHomeView } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";
import { A_FEW_RECORDS } from "../../src/page-home.js";

/**
 * AN EMPTY APP OPENS ON WHAT TO ADD FIRST, AND A FEW RECORDS ON WHAT THEY ARE
 * (Roadmap f-first-home-leads-with-jobs-not-zeros). A near-first app on
 * Graview Cloud opened on "0 skills, 0 designs, 0 tools…" and "Nothing right
 * now.". Given the design `composeDesign` proposes, its home on the routed
 * face says no count of nothing and stands no section with nothing in it:
 * empty, the way in alone; with records, the composed home, its job first.
 */
const studio = {
  format: "graview-document",
  formatVersion: 1,
  name: "Studio kit",
  kinds: {
    skill: { noun: "skill", plural: "skills", fields: { name: { type: "string", required: true } } },
    design: { noun: "design", plural: "designs", fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["draft", "review", "shipped"] } }, edges: { skill: { to: ["skill"], cardinality: "one" } } },
    tool: { noun: "tool", plural: "tools", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-skill": { title: "Add a skill", creates: "skill" }, "add-design": { title: "Add a design", creates: "design" }, "add-tool": { title: "Add a tool", creates: "tool" } },
  purpose: { jobs: [{ name: "in-review", ask: "Which designs are waiting for review?", kind: "design", where: "status == 'review'" }] },
  roles: ["owner"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }] },
} as unknown as GraviewDocument;
const edited = editDocument(studio, composeDesign(studio).edits);
if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
const compiled = compileDocument(edited.document);
if (!compiled.ok) throw new Error("the studio did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
/** The studio as written, with no composed home: drawn the built-in home, as a TypeScript app or a document whose owner never took the composer's home is. */
const plain = compileDocument(studio);
if (!plain.ok) throw new Error("the plain studio did not compile");
const builtIn = plain.app as GraviewApp<AnySchema>;

beforeAll(() => Promise.all([fetchDeclaredLenses(), fetchHomeView()]));

async function home(nodes: readonly Record<string, unknown>[], drawn: GraviewApp<AnySchema> = app, seat: Principal = owner) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = new Store<AnySchema>({ schema: drawn.schema, mutations: drawn.mutations ?? [], policy: drawn.policy!, snapshot: { nodes, edges: [] } as never });
  await act(async () => root.render(<PagesApp context={{ store, views: declaredViews(drawn), principal: seat, app: drawn }} initialPath="/" />));
  await act(async () => new Promise((done) => setTimeout(done, 30)));
  const main = host.querySelector("main");
  // What a person reads: the words, not the stylesheets a section carries.
  const read = main?.cloneNode(true) as HTMLElement | undefined;
  read?.querySelectorAll("style").forEach((style) => style.remove());
  const said = read?.textContent ?? "";
  const heading = host.querySelector("main h2")?.textContent ?? null;
  const chips = [...(main?.querySelectorAll('[data-testid="kinds"] li') ?? [])].map((chip) => chip.textContent);
  const jobs = [...(main?.querySelectorAll('[data-testid="job"], [data-testid="job-quiet"]') ?? [])].map((job) => ({ job: job.getAttribute("data-job"), rows: job.querySelectorAll('[data-testid="job-row"]').length }));
  const emptyPictures = main?.querySelectorAll('[data-testid="picture-empty"]').length ?? 0;
  const quiet = [...(main?.querySelectorAll('[data-testid="job-quiet"]') ?? [])].map((line) => line.textContent);
  const jobsSection = main?.querySelector('[data-testid="jobs"]') !== null && main?.querySelector('[data-testid="jobs"]') !== undefined;
  await act(async () => root.unmount());
  host.remove();
  return { said, heading, chips, jobs, emptyPictures, quiet, jobsSection };
}

const ZERO = /(?:^|[^\d])0\s*\p{L}|\bzero\b|none yet|nothing right now|right now\.|yet\b(?! —)/iu;

describe("a near-first app's home on the routed face", () => {
  it("empty, says only what to add first: no job with nothing waiting, no picture of nothing, no row of none", async () => {
    const { said, heading } = await home([]);
    expect(heading).toBe("Nothing here yet.");
    expect(said).toContain("Begin with “Add a skill”, under Skills.");
    expect(said.replace("Nothing here yet.", "")).not.toMatch(ZERO);
    expect(said).not.toContain("Which designs are waiting for review?");
    expect(said).not.toContain("What is here");
  });

  it("with one, two or three records, counts only what it holds, and leads with its job once a record waits", async () => {
    const tool = { id: "t1", kind: "tool", name: "Figma" };
    const skill = { id: "s1", kind: "skill", name: "Type" };
    const design = { id: "d1", kind: "design", name: "Poster", status: "review" };
    const seen = [await home([tool]), await home([tool, skill]), await home([tool, skill, design])];
    expect(seen.map((one) => one.heading)).toEqual(["One tool.", "One skill and one tool.", "Which designs are waiting for review?"]);
    for (const one of seen) expect(one.said).not.toMatch(ZERO);
  });
});

/*
 * THE BUILT-IN HOME WITH A FEW RECORDS (Roadmap f-built-in-home-few-records-no-zeros). An app with no
 * composed home — written in TypeScript, or a document whose owner never took the composer's — was still
 * drawn "Skills none yet" and "Which designs are waiting for review? No designs right now." once it held
 * a record or two. It says only what is here.
 */
describe("the built-in home of an app with one, two or three records", () => {
  const tool = { id: "t1", kind: "tool", name: "Figma" };
  const skill = { id: "s1", kind: "skill", name: "Type" };
  const shipped = { id: "d1", kind: "design", name: "Poster", status: "shipped" };

  it("draws no chip for a kind with no records, no job whose list is empty and no picture of nothing", async () => {
    for (const [nodes, chips] of [
      [[tool], ["Tools1"]],
      [[tool, skill], ["Skills1", "Tools1"]],
      [[tool, skill, shipped], ["Skills1", "Designs1", "Tools1"]],
    ] as const) {
      const seen = await home(nodes, builtIn);
      expect(seen.said, `${nodes.length} records`).not.toContain("none yet");
      expect(seen.said).not.toMatch(ZERO);
      expect(seen.chips).toEqual(chips);
      // The job asks for designs in review, and none is: it is not drawn at all.
      expect(seen.jobs).toEqual([]);
      expect(seen.emptyPictures).toBe(0);
    }
  });

  it("and leads with the job once a record waits, drawing only it", async () => {
    const seen = await home([tool, { id: "d2", kind: "design", name: "Leaflet", status: "review" }], builtIn);
    expect(seen.heading).toBe("Which designs are waiting for review?");
    expect(seen.jobs).toEqual([{ job: "in-review", rows: 1 }]);
    expect(seen.said).not.toMatch(ZERO);
  });
});

/*
 * A QUIET JOB IS SAID AGAIN PAST A FEW RECORDS (Graview HQ feature:f-built-in-home-quiet-jobs-past-a-few-records).
 * Hiding a job with nothing waiting is for a nearly empty app: with real data, "No designs right now." is
 * information. The bound is the few-records rule's own, `A_FEW_RECORDS`.
 */
describe("the built-in home's quiet jobs either side of a few records", () => {
  const records = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, kind: "tool", name: `Tool ${String.fromCharCode(65 + i)}` }));

  it("holds the bound the few-records rule names: three", () => {
    expect(A_FEW_RECORDS).toBe(3);
  });

  it("leaves the quiet job off at one to three records", async () => {
    for (let n = 1; n <= A_FEW_RECORDS; n += 1) {
      const seen = await home(records(n), builtIn);
      expect(seen.jobs, `${n} records`).toEqual([]);
      expect(seen.quiet, `${n} records`).toEqual([]);
    }
  });

  it("draws it with its quiet line from four records up, in the jobs section", async () => {
    for (const n of [A_FEW_RECORDS + 1, A_FEW_RECORDS + 5]) {
      const seen = await home(records(n), builtIn);
      expect(seen.quiet, `${n} records`).toEqual(["Which designs are waiting for review? No designs right now."]);
      expect(seen.jobsSection, `${n} records`).toBe(true);
    }
  });

  it("leaves the composed home as it was: no quiet job at four records", async () => {
    const seen = await home(records(A_FEW_RECORDS + 1));
    expect(seen.quiet).toEqual([]);
    expect(seen.said).not.toMatch(ZERO);
  });
});

/*
 * THE BEGINNING IS ONE THE SEAT MAY TAKE, JUDGED BY WHAT IT SEES (Roadmap f-built-in-home-few-records-no-zeros).
 * A graph holding records a seat may not see is, to that seat, empty: its home is the way in, naming an act it
 * may take, never the composed home's "Begin by adding a skill" over records it cannot open.
 */
describe("a seat that sees none of what the graph holds", () => {
  // The helper's own record, of the people kind, is one the helper sees: the graph is not empty to them, only what the home lists is.
  const sighted = {
    ...studio,
    kinds: { ...studio.kinds, member: { noun: "member", plural: "members", people: true, fields: { name: { type: "string", required: true } } } },
    roles: ["owner", "helper"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["helper"], mutations: ["add-tool"] }], sees: [{ roles: ["owner"], kinds: ["skill", "design"] }, { roles: "*", kinds: ["tool", "member"] }] },
  } as unknown as GraviewDocument;
  const designed = editDocument(sighted, composeDesign(sighted).edits);
  if (!designed.ok) throw new Error(JSON.stringify(designed.findings));
  const out = compileDocument(designed.document);
  if (!out.ok) throw new Error("the sighted studio did not compile");
  const sightedApp = out.app as GraviewApp<AnySchema>;
  const helper: Principal = { kind: "human", id: "m1", roles: ["helper"] };
  const hidden = [{ id: "m1", kind: "member", name: "Hal" }, { id: "s1", kind: "skill", name: "Type" }, { id: "d1", kind: "design", name: "Poster", status: "review" }];

  it("is told to begin with an act it may take, not the composed home's beginning", async () => {
    const seen = await home(hidden, sightedApp, helper);
    expect(seen.said).toContain("Begin with “Add a tool”, under Tools.");
    expect(seen.said).not.toContain("Begin by adding a skill");
    expect(seen.said).not.toContain("Poster");
  });

  it("while the owner, who sees them, is drawn the composed home", async () => {
    const seen = await home(hidden, sightedApp, owner);
    expect(seen.heading).toBe("Which designs are waiting for review?");
  });
});
