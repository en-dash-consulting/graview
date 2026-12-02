import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { composeDesign, homeFromDeclaration } from "../../src/compose.js";
import { describePlace } from "../../src/describe.js";
import { blockContextFor, compileBlocks, resolveBlocks, type ResolvedBlock } from "../../src/blocks.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { designFindings } from "../../src/document/design-findings.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/**
 * A FIRST HOME LEADS WITH ITS JOBS, NEVER "0 … AND 0 …" (Roadmap
 * f-first-home-leads-with-jobs-not-zeros). Graview Cloud's audit found a
 * near-first app whose composed home opened on "0 skills, 0 designs, 0
 * tools…" and then "Nothing right now.": the headline counted every kind,
 * zeros included, and a job's list said it was empty. The home composed
 * from the declaration now never says a count of nothing, leaves out a
 * section with nothing in it, leads with the app's jobs where it declares
 * them, and tells an empty app what to add first, in its own words.
 */
const studio: GraviewDocument = {
  format: "graview-document",
  formatVersion: 1,
  name: "Studio kit",
  description: "The skills, designs and tools the studio keeps.",
  kinds: {
    skill: { noun: "skill", plural: "skills", fields: { name: { type: "string", required: true }, level: { type: "enum", options: ["learning", "practiced", "taught"] } } },
    design: { noun: "design", plural: "designs", fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["draft", "review", "shipped"] } }, edges: { uses: { to: ["tool"], cardinality: "many" }, skill: { to: ["skill"], cardinality: "one" } } },
    tool: { noun: "tool", plural: "tools", fields: { name: { type: "string", required: true }, owner: { type: "string" } } },
  },
  acts: { "add-skill": { title: "Add a skill", creates: "skill" }, "add-design": { title: "Add a design", creates: "design" }, "add-tool": { title: "Add a tool", creates: "tool" } },
  roles: ["owner"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }] },
} as GraviewDocument;

const withJobs = {
  ...studio,
  purpose: {
    jobs: [
      { name: "in-review", ask: "Which designs are waiting for review?", kind: "design", where: "status == 'review'" },
      { name: "drafts", ask: "Which designs are still drafts?", kind: "design", where: "status == 'draft'" },
    ],
  },
} as GraviewDocument;

const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
const applied = (document: GraviewDocument, edits: readonly unknown[]) => {
  const out = editDocument(document, edits);
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.document;
};
const compiled = (document: GraviewDocument) => {
  const out = compileDocument(document, { today: () => "2026-12-01" });
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.app as GraviewApp<AnySchema>;
};
const homeOf = (document: GraviewDocument) => (homeFromDeclaration(document)!.edit as unknown as { blocks: Record<string, unknown>[] }).blocks;

/** The composed home's blocks as a seat holding these records is drawn them: what each face draws, and `describePlace` says. */
function drawn(document: GraviewDocument, nodes: readonly Record<string, unknown>[], edges: readonly Record<string, unknown>[] = []): readonly ResolvedBlock[] {
  const app = compiled(applied(document, [{ op: "set-home", blocks: homeOf(document) }]));
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: { nodes, edges } as never });
  return resolveBlocks(compileBlocks(homeOf(document)), blockContextFor(store, owner, null, { heading: 2, firstHeading: 1 }));
}
/** What is shown, flattened: each shown block's words, and each list's record count. */
function shown(blocks: readonly ResolvedBlock[]): { t: string; text: string; level?: number; count?: number }[] {
  return blocks.flatMap((block): { t: string; text: string; level?: number; count?: number }[] => {
    if (block.t === "when") return block.shown ? shown(block.blocks) : [];
    if (block.t === "group") return shown(block.blocks);
    if (block.t === "list") {
      return [{ t: "list", text: "", count: block.members.length + (block.rest?.length ?? 0) }];
    }
    const text = (block as { text?: string }).text ?? "";
    return [{ t: block.t, text, ...(block.t === "headline" ? { level: (block as { level: number }).level } : {}) }];
  });
}
const ZERO = /\b(0|zero|none)\b|nothing right now|no \w+ ahead/i;

const SEEDS: Record<number, { nodes: Record<string, unknown>[]; edges: Record<string, unknown>[] }> = {
  0: { nodes: [], edges: [] },
  1: { nodes: [{ id: "t1", kind: "tool", name: "Figma" }], edges: [] },
  2: { nodes: [{ id: "t1", kind: "tool", name: "Figma" }, { id: "s1", kind: "skill", name: "Type", level: "taught" }], edges: [] },
  3: {
    nodes: [{ id: "t1", kind: "tool", name: "Figma" }, { id: "s1", kind: "skill", name: "Type", level: "taught" }, { id: "d1", kind: "design", name: "Poster", status: "shipped" }],
    edges: [{ id: "e1", kind: "uses", from: "d1", to: "t1" }],
  },
};

describe("the home composed from a declaration", () => {
  it("never says a zero count, and leaves out a section with nothing in it, with 0, 1, 2 or 3 records", () => {
    for (const document of [studio, withJobs]) {
      for (const [records, seed] of Object.entries(SEEDS)) {
        const said = shown(drawn(document, seed.nodes, seed.edges));
        const words = said.map((part) => part.text).join(" | ");
        expect(words, `${document.name}${document.purpose ? " with jobs" : ""}, ${records} records`).not.toMatch(ZERO);
        // Every list shown has records in it, and every title stands over one.
        expect(said.filter((part) => part.t === "list" && part.count === 0)).toEqual([]);
        said.forEach((part, at) => {
          if (part.t === "title") expect(said[at + 1]?.t, `"${part.text}" stands over a list`).toBe("list");
        });
        // One headline, the page's heading.
        expect(said.filter((part) => part.t === "headline")).toEqual([expect.objectContaining({ level: 1 })]);
      }
    }
  });

  it("counts only the kinds that hold something", () => {
    expect(shown(drawn(studio, SEEDS[1]!.nodes)).find((part) => part.t === "headline")!.text).toBe("One tool.");
    expect(shown(drawn(studio, SEEDS[2]!.nodes)).find((part) => part.t === "headline")!.text).toBe("One skill and one tool.");
    expect(shown(drawn(studio, SEEDS[3]!.nodes, SEEDS[3]!.edges)).find((part) => part.t === "headline")!.text).toBe("One design, one skill and one tool.");
  });

  it("and the critic it is held to says nothing of it, nor of the composed design around it", () => {
    for (const document of [studio, withJobs]) {
      const designed = applied(document, composeDesign(document).edits);
      expect(compileDocument(designed).ok).toBe(true);
      expect(designFindings(designed).filter((finding) => finding.severity === "warning")).toEqual([]);
      expect(JSON.stringify(designed.views?.home)).not.toMatch(/"empty"/);
    }
  });

  it("and a declared home that answers no job is given the job's records only while it has some (design-job-unanswered)", () => {
    const declared = { ...withJobs, views: { home: [{ headline: "The kit" }, { list: "all('tool')", as: "row" }] } } as unknown as GraviewDocument;
    const finding = designFindings(declared).filter((one) => one.code === "design-job-unanswered").at(-1)!;
    const home = (finding.edits![0] as { blocks: unknown[] }).blocks;
    expect(JSON.stringify(home)).not.toMatch(/Nothing right now|"empty"/);
    expect(home.at(-1)).toEqual({ when: "count(all('design') where (status == 'draft')) > 0", show: [{ title: "Which designs are still drafts?" }, { list: "all('design') where (status == 'draft')", as: "row", limit: 5 }] });
  });
});

describe("an app with no records", () => {
  it("gets one line on its home saying what to add first, named from its declaration", () => {
    expect(shown(drawn(studio, []))).toEqual([{ t: "headline", text: "Begin by adding a skill, then its designs.", level: 1 }]);
  });

  it("names the kind others belong to first, and what belongs to it", () => {
    const party = {
      ...studio,
      name: "Garden party",
      kinds: {
        guest: { noun: "guest", plural: "guests", fields: { name: { type: "string", required: true } }, edges: { household: { to: ["household"], cardinality: "one" } } },
        household: { noun: "household", plural: "households", fields: { name: { type: "string", required: true } } },
        note: { noun: "note", plural: "notes", fields: { name: { type: "string", required: true } } },
      },
      acts: { "add-guest": { title: "Add a guest", creates: "guest" }, "add-household": { title: "Add a household", creates: "household" }, "add-note": { title: "Add a note", creates: "note" } },
    } as unknown as GraviewDocument;
    expect(shown(drawn(party, []))).toEqual([{ t: "headline", text: "Begin by adding a household, then its guests.", level: 1 }]);
    // An act that creates it comes first: a kind nobody can add is not where to begin.
    const unmade = { ...party, acts: { "add-note": { title: "Add a note", creates: "note" } } } as unknown as GraviewDocument;
    expect(shown(drawn(unmade, []))).toEqual([{ t: "headline", text: "Begin by adding a note.", level: 1 }]);
  });
});

describe("where the app declares its jobs", () => {
  const reviewed = { nodes: [...SEEDS[3]!.nodes, { id: "d2", kind: "design", name: "Leaflet", status: "review" }, { id: "d3", kind: "design", name: "Badge", status: "draft" }], edges: SEEDS[3]!.edges };

  it("the home leads with the first job with records waiting: its question the headline, its records under it", () => {
    const said = shown(drawn(withJobs, reviewed.nodes, reviewed.edges));
    expect(said[0]).toEqual({ t: "headline", text: "Which designs are waiting for review?", level: 1 });
    expect(said[1]).toEqual({ t: "list", text: "", count: 1 });
    // The next job waiting follows, under its question.
    expect(said[2]).toEqual({ t: "title", text: "Which designs are still drafts?" });
    expect(said[3]).toEqual({ t: "list", text: "", count: 1 });
  });

  it("a job with nothing waiting is left out, and the next one leads", () => {
    const drafts = { nodes: [...SEEDS[3]!.nodes, { id: "d3", kind: "design", name: "Badge", status: "draft" }], edges: SEEDS[3]!.edges };
    const said = shown(drawn(withJobs, drafts.nodes, drafts.edges));
    expect(said[0]).toEqual({ t: "headline", text: "Which designs are still drafts?", level: 1 });
    expect(said.map((part) => part.text)).not.toContain("Which designs are waiting for review?");
  });

  it("with no job waiting, the home says what it holds", () => {
    expect(shown(drawn(withJobs, SEEDS[2]!.nodes))[0]).toEqual({ t: "headline", text: "One skill and one tool.", level: 1 });
  });

  it("and so does describePlace, which a host reads before it says the app is done", () => {
    const app = compiled(applied(withJobs, [{ op: "set-home", blocks: homeOf(withJobs) }]));
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: reviewed as never });
    const described = describePlace(store, owner, "home", { app: app as never });
    if (!described.ok) throw new Error(described.error);
    expect(described.description.parts[0]).toMatchObject({ t: "heading", level: 1, text: "Which designs are waiting for review?" });
  });

  it("a job for some roles is the derived home's, which knows the seat: a home drawn for every seat does not lead with it", () => {
    const forSome = { ...withJobs, purpose: { jobs: [{ ...withJobs.purpose!.jobs![0]!, roles: ["owner"] }] } } as GraviewDocument;
    expect(JSON.stringify(homeOf(forSome))).not.toContain("waiting for review");
  });
});

describe("what the home may hold", () => {
  it("an app of very many kinds and long jobs is still given a home, a condition past an expression's 2,000 characters left out", () => {
    const kinds: Record<string, unknown> = {};
    for (let n = 0; n < 60; n += 1) kinds[`kind-number-${n}`] = { noun: `thing ${n}`, plural: `things ${n}`, fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["open", "done"] } } };
    const where = Array.from({ length: 8 }, (_, n) => `name != 'a rather long name number ${n}'`).join(" and ");
    const big = {
      ...studio,
      kinds,
      acts: { "add-first": { title: "Add one", creates: "kind-number-0" } },
      purpose: { jobs: [0, 1, 2].map((n) => ({ name: `job-${n}`, ask: `Which things ${n} are open?`, kind: `kind-number-${n}`, where: `status == 'open' and ${where}` })) },
    } as unknown as GraviewDocument;
    const home = homeFromDeclaration(big)!.edit as unknown as { blocks: { when: string }[] };
    expect(home.blocks.some((block) => block.when.includes("Which things 0") || JSON.stringify(block).includes("Which things 0"))).toBe(true);
    expect(home.blocks.every((block) => block.when.length <= 2000)).toBe(true);
    expect(composeDesign(big).edits.some((edit) => edit.op === "set-home")).toBe(true);
  });

  it("a question with a brace in it is not made a headline, which would read it as a placeholder", () => {
    const braced = { ...withJobs, purpose: { jobs: [{ ...withJobs.purpose!.jobs![0]!, ask: "Which {designs} wait?" }] } } as GraviewDocument;
    expect(JSON.stringify(homeOf(braced))).not.toContain("{designs}");
    expect(composeDesign(braced).edits.some((edit) => edit.op === "set-home")).toBe(true);
  });

  it("a headline in a condition after another block is a section's, not the page's heading", () => {
    const app = compiled(studio);
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: { nodes: SEEDS[1]!.nodes, edges: [] } as never });
    const blocks = compileBlocks([{ list: "all('tool')", as: "row" }, { when: "count(all('tool')) > 0", show: [{ headline: "Tools" }] }]);
    const said = shown(resolveBlocks(blocks, blockContextFor(store, owner, null, { heading: 2, firstHeading: 1 })));
    expect(said.find((part) => part.t === "headline")).toEqual({ t: "headline", text: "Tools", level: 2 });
  });
});

/*
 * THE BEGINNING IS ONE THE SEAT MAY TAKE (Roadmap f-built-in-home-few-records-no-zeros). A member whose
 * seat sees only their own record, the graph holding records it may not see, was described the composed
 * home's beginning, "Begin by adding a skill", which names an act the seat may not take. The home is the
 * way in for that seat, as the routed face draws it: an act it may take, judged by what it sees.
 */
describe("a seat that sees none of what the graph holds but its own record", () => {
  const sighted = {
    ...studio,
    kinds: { ...studio.kinds, member: { noun: "member", plural: "members", people: true, fields: { name: { type: "string", required: true } } } },
    roles: ["owner", "helper"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["helper"], mutations: ["add-tool"] }], sees: [{ roles: ["owner"], kinds: ["skill", "design"] }, { roles: "*", kinds: ["tool", "member"] }] },
  } as unknown as GraviewDocument;
  const app = compiled(applied(sighted, composeDesign(sighted).edits));
  const snapshot = { nodes: [{ id: "m1", kind: "member", name: "Hal" }, { id: "s1", kind: "skill", name: "Type" }, { id: "d1", kind: "design", name: "Poster", status: "review" }], edges: [] };
  const words = (principal: Principal) => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: structuredClone(snapshot) as never });
    const described = describePlace(store, principal, "home", { app: app as never });
    if (!described.ok) throw new Error(described.error);
    return described.description.parts.map((part) => (part as { text?: string }).text ?? "");
  };

  it("is described the beginning an act it may take names, not the composed home's", () => {
    const said = words({ kind: "human", id: "m1", roles: ["helper"] });
    expect(said).toEqual(["Studio kit", "Nothing here yet.", "Begin with “Add a tool”, under tools."]);
    expect(said.join(" ")).not.toContain("Begin by adding a skill");
  });

  it("while the owner, who sees what is there, is described the composed home and no beginning", () => {
    const said = words(owner);
    // Skills and designs are not every seat's to see, so the headline counts neither: the app's description, over its job's list.
    expect(said[0]).toBe("The skills, designs and tools the studio keeps.");
    expect(said.join(" ")).not.toContain("Begin");
  });
});
