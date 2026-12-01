import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as entry from "@graview/core/compose";
import { compileDocument } from "../../src/check.js";
import { composeDesign, glanceFromDeclaration, homeFromDeclaration, rowFromDeclaration } from "../../src/compose.js";
import { describePlace } from "../../src/describe.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { designFindings } from "../../src/document/design-findings.js";
import { createSchema, defineApp, defineNode, sayIn, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { declareInstallation } from "../../src/installation.js";

/**
 * COMPOSEDESIGN PROPOSES A HOME AND ROWS FOR A PLAIN DOCUMENT (Roadmap
 * f-compose-home-from-declaration). Graview Cloud composed a first home —
 * a count headline, a dated-first list per kind — and a row and a glance
 * for each kind itself, because `composeDesign` proposed only an accent
 * for a plain document: its critic fixes only what it warns about, and
 * plain kinds raise no warning. It now proposes them, only what is
 * missing, saying what the derived defaults say; and the words a host
 * composes with are on a public entry.
 */
const plain: GraviewDocument = {
  format: "graview-document",
  formatVersion: 1,
  name: "Thanksgiving",
  kinds: {
    dish: { noun: "dish", plural: "dishes", fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["proposed", "confirmed"], default: "proposed" }, course: { type: "enum", options: ["main", "side", "dessert"] }, notes: { type: "text" } } },
    moment: { noun: "schedule item", plural: "schedule", fields: { name: { type: "string", required: true }, who: { type: "string" }, at: { type: "datetime" }, modifiedAt: { type: "datetime" } } },
    room: { noun: "room", plural: "rooms", fields: { name: { type: "string", required: true }, seats: { type: "integer" } } },
  },
  acts: { "add-dish": { title: "Add a dish", creates: "dish" }, "add-moment": { title: "Add to the schedule", creates: "moment" }, "add-room": { title: "Add a room", creates: "room" } },
  roles: ["owner"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }] },
} as GraviewDocument;

const applied = (document: GraviewDocument, edits: readonly unknown[]) => {
  const out = editDocument(document, edits);
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.document;
};
const compiled = (document: GraviewDocument) => {
  const out = compileDocument(document, { today: () => "2026-11-11" });
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.app as GraviewApp<AnySchema>;
};
const of = (edits: readonly unknown[], op: string, kind: string) => edits.find((edit) => (edit as { op: string }).op === op && (edit as { kind?: string }).kind === kind) as Record<string, unknown> | undefined;

describe("composeDesign on a plain document with no home", () => {
  const { edits, said } = composeDesign(plain);
  const home = edits.find((edit) => edit.op === "set-home") as { blocks: Record<string, unknown>[] } | undefined;

  it("proposes a home of a count headline, said in English's plural where the declared one is not a count, and a list per kind, dated kinds first", () => {
    // The headline for each set of kinds that holds something, the whole first; then what to add first.
    expect(home!.blocks[0]).toEqual({
      when: "count(all('dish')) > 0 and count(all('moment')) > 0 and count(all('room')) > 0",
      show: [{ headline: "{count(all('dish')) | words | capital} {all('dish') | plural: 'dish'}, {count(all('moment')) | words} {all('moment') | plural: 'schedule item'} and {count(all('room')) | words} {all('room') | plural: 'room'}." }],
    });
    expect(home!.blocks[6]).toEqual({ when: "count(all('dish')) > 0 and count(all('moment')) == 0 and count(all('room')) == 0", show: [{ headline: "{count(all('dish')) | words | capital} {all('dish') | plural: 'dish'}." }] });
    expect(home!.blocks[7]).toEqual({ when: "count(all('dish')) == 0 and count(all('moment')) == 0 and count(all('room')) == 0", show: [{ headline: "Begin by adding a dish." }] });
    expect(home!.blocks.slice(8)).toEqual([
      { when: "count(all('moment') where not (at < today())) > 0", show: [{ title: "Schedule" }, { list: "all('moment') where not (at < today())", as: "row", sort: "at", limit: 5 }] },
      { when: "count(all('dish')) > 0", show: [{ title: "Dishes" }, { list: "all('dish')", as: "row", sort: { by: "status", direction: "choices" }, limit: 10 }] },
      { when: "count(all('room')) > 0", show: [{ title: "Rooms" }, { list: "all('room')", as: "row", limit: 10 }] },
    ]);
    expect(said).toContain("The app has no home of its own, so it opens on how many dishes, schedule and rooms it holds, never counting one it has none of, then a list of its schedule, dishes and rooms, each only where it holds some, the schedule first, from today on; with nothing in it yet, it says what to add first.");
  });

  it("and an app with nothing in it yet is described as the face draws it: its way in, not a page of noughts", () => {
    const app = compiled(applied(plain, edits));
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [] });
    const described = describePlace(store, { kind: "human", id: "u:owner", roles: ["owner"] }, "home", { app: app as never });
    if (!described.ok) throw new Error(described.error);
    expect(described.description.drawnBy).toBe("derived");
    expect(described.description.text).not.toMatch(/[Zz]ero/);
    expect(described.description.text).toContain("Nothing here yet.");
    expect(described.description.text).toMatch(/Begin with “Add (a dish|to the schedule|a room)”, under /);
  });

  it("as edits graview check takes, with nothing left for the critic to warn of", () => {
    const document = applied(plain, edits);
    const out = compileDocument(document);
    expect(out.ok).toBe(true);
    expect(out.ok ? out.findings.filter((finding) => finding.severity === "error") : []).toEqual([]);
    expect(designFindings(document).filter((finding) => finding.severity === "warning")).toEqual([]);
  });
});

describe("a row and a glance for each kind that has none", () => {
  const { edits } = composeDesign(plain);

  it("lead with the kind's date — never a bookkeeping one — and its status, named first in a row, each only where a record holds it", () => {
    expect(of(edits, "set-glance", "moment")).toEqual({ op: "set-glance", kind: "moment", fields: ["at", "who"] });
    expect(of(edits, "set-glance", "dish")).toEqual({ op: "set-glance", kind: "dish", fields: ["status", "course"] });
    expect(of(edits, "set-view", "moment")).toEqual({ op: "set-view", kind: "moment", slot: "row", blocks: [{ title: "{name}" }, { when: "present(at)", show: [{ text: "{at | glance}" }] }] });
    expect(of(edits, "set-view", "dish")).toEqual({ op: "set-view", kind: "dish", slot: "row", blocks: [{ title: "{name}" }, { when: "present(status)", show: [{ text: "{status}" }] }] });
  });

  it("and give a kind with neither a date nor a choice the facts a glance would say", () => {
    expect(of(edits, "set-glance", "room")).toEqual({ op: "set-glance", kind: "room", fields: ["seats"] });
    expect(of(edits, "set-view", "room")).toEqual({ op: "set-view", kind: "room", slot: "row", blocks: [{ title: "{name}" }, { when: "present(seats)", show: [{ text: "{seats | glance}" }] }] });
  });

  it("and leave a kind with nothing past its name, or only a yes or no, to the derived row", () => {
    const flagged = { ...plain, kinds: { tag: { fields: { name: { type: "string", required: true }, pinned: { type: "boolean" } } } } } as unknown as GraviewDocument;
    expect(rowFromDeclaration(flagged, "tag")).toBeUndefined();
    expect(glanceFromDeclaration(flagged, "tag")!.edit).toEqual({ op: "set-glance", kind: "tag", fields: ["pinned"] });
    const named = { ...plain, kinds: { tag: { fields: { name: { type: "string", required: true } } } } } as unknown as GraviewDocument;
    expect(rowFromDeclaration(named, "tag")).toBeUndefined();
    expect(glanceFromDeclaration(named, "tag")).toBeUndefined();
  });

  it("each say what they are in the kind's and its fields' words", () => {
    expect(rowFromDeclaration(plain, "moment")!.said).toBe("Each schedule item is listed by its name, then its at, so a list of them reads at a glance.");
    expect(glanceFromDeclaration(plain, "dish")!.said).toBe("A glance at a dish says its status and course.");
  });

  it("leaves out of a glance every field the record's name already says", () => {
    const labeled = { ...plain, kinds: { guest: { label: "{first} {last} ({status})", fields: { first: { type: "string", required: true }, last: { type: "string" }, status: { type: "enum", options: ["invited", "coming", "declined"] }, arrives: { type: "date" }, diet: { type: "string" } } } } } as unknown as GraviewDocument;
    expect(glanceFromDeclaration(labeled, "guest")!.edit).toEqual({ op: "set-glance", kind: "guest", fields: ["arrives", "diet"] });
  });

  it("finds a status by its role or its choices, not its name alone", () => {
    const named = { ...plain, kinds: { job: { fields: { name: { type: "string", required: true }, statusNote: { type: "enum", options: ["a", "b"] }, step: { type: "enum", options: ["queued", "running", "shipped"] } } } } } as unknown as GraviewDocument;
    expect(glanceFromDeclaration(named, "job")!.edit).toEqual({ op: "set-glance", kind: "job", fields: ["step", "statusNote"] });
    const roled = { ...plain, kinds: { job: { fieldRoles: { status: "lane" }, fields: { name: { type: "string", required: true }, lane: { type: "enum", options: ["left", "right"] } } } } } as unknown as GraviewDocument;
    expect(glanceFromDeclaration(roled, "job")!.edit).toEqual({ op: "set-glance", kind: "job", fields: ["lane"] });
  });
});

describe("a composed row says the moment exactly as the derived glance does", () => {
  const document = applied(plain, composeDesign(plain).edits);
  const app = compiled(document);
  const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
  const rowOf = (node: Record<string, unknown>) => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: { nodes: [node], edges: [] } as never });
    const described = describePlace(store, owner, "home", { app: app as never });
    if (!described.ok) throw new Error(described.error);
    const list = described.description.parts.find((part) => part.t === "list") as unknown as { groups: { items: { title: string; parts: { text: string }[] }[] }[] };
    return list.groups[0]!.items[0]!;
  };

  it("names the zone where nobody's clock says it, and says nothing for a record with no date or a value that is not one", () => {
    sayIn({ appTimeZone: "Asia/Tokyo" });
    try {
      expect(rowOf({ id: "m1", kind: "moment", name: "Dinner", at: "2031-03-12T14:30:00Z" })).toEqual({ id: "m1", kind: "moment", title: "Dinner", parts: [{ t: "text", text: "Mar 12, 2031, 11:30 PM GMT+9" }] });
      expect(rowOf({ id: "m2", kind: "moment", name: "Toast" }).parts).toEqual([]);
    } finally {
      sayIn({});
    }
  });

  it("says a date that repeats by its rule and its next day, as the derived glance does", () => {
    const chores = { ...plain, kinds: { chore: { noun: "chore", plural: "chores", fields: { name: { type: "string", required: true }, due: { type: "date", repeats: true } } } }, acts: { "add-chore": { title: "Add a chore", creates: "chore" } } } as unknown as GraviewDocument;
    const app = compiled(applied(chores, composeDesign(chores).edits));
    const node = { id: "c1", kind: "chore", name: "Bins", due: "2026-11-10", dueRepeat: { every: "week", on: ["tue"] } };
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: { nodes: [node], edges: [] } as never, today: () => "2026-11-11" } as never);
    const described = describePlace(store, owner, "home", { app: app as never, today: "2026-11-11" });
    if (!described.ok) throw new Error(described.error);
    const list = described.description.parts.find((part) => part.t === "list") as unknown as { groups: { items: { parts: { text: string }[] }[] }[] };
    expect(list.groups[0]!.items[0]!.parts.map((part) => part.text)).toEqual(["Every Tuesday, next Nov 17"]);
  });
});

describe("the composed home keeps to what each seat sees", () => {
  const office = {
    ...plain,
    name: "Office",
    kinds: {
      review: { noun: "salary review", plural: "salary reviews", fields: { name: { type: "string", required: true }, at: { type: "datetime" } } },
      task: { noun: "task", plural: "tasks", fields: { name: { type: "string", required: true }, due: { type: "date" } } },
    },
    acts: { "add-task": { title: "Add a task", creates: "task" }, "add-review": { title: "Add a review", creates: "review" } },
    roles: ["owner", "staff"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["staff"], mutations: ["add-task"] }], sees: [{ roles: ["owner"], kinds: ["review", "task"] }, { roles: ["staff"], kinds: ["task"] }] },
  } as unknown as GraviewDocument;

  const seats = (document: GraviewDocument) => {
    const home = homeFromDeclaration(document)!.edit as unknown as { blocks: Record<string, unknown>[] };
    const app = compiled(applied(document, [home]));
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, invariants: app.invariants ?? [], snapshot: { nodes: [{ id: "r1", kind: "review", name: "Ann" }, { id: "t1", kind: "task", name: "File it" }], edges: [] } as never });
    const as = (principal: Principal) => {
      const described = describePlace(store, principal, "home", { app: app as never });
      if (!described.ok) throw new Error(described.error);
      return described.description.text;
    };
    return { home, as };
  };

  it("counts in its headline only kinds every seat sees — one that holds no role too — and stands each list only where its seat has some to see", () => {
    const { home, as } = seats(office);
    // Every role sees tasks, but a seat that holds no role sees nothing here: the headline counts nothing, and is the app's name while it holds something.
    expect(home.blocks[0]).toEqual({ when: "(count(all('review')) > 0 or count(all('task')) > 0)", show: [{ headline: "Office" }] });
    expect(as({ kind: "human", id: "u:s", roles: ["staff"] })).not.toMatch(/salary|review/i);
    expect(as({ kind: "human", id: "u:s", roles: ["staff"] })).toMatch(/Tasks/);
    for (const nobody of [{ kind: "human", id: "u:v", roles: [] }, { kind: "agent", id: "a:1" }] as Principal[]) {
      const said = as(nobody);
      expect(said).not.toMatch(/[Zz]ero/);
      expect(said).not.toMatch(/salary|review|task/i);
    }
  });

  it("and counts a kind a sight shows everyone", () => {
    const open = { ...office, policy: { ...office.policy, sees: [{ roles: ["owner"], kinds: ["review"] }, { roles: "*", kinds: ["task"] }] } } as unknown as GraviewDocument;
    const { home, as } = seats(open);
    expect(home.blocks[0]).toEqual({ when: "count(all('task')) > 0", show: [{ headline: "{count(all('task')) | words | capital} {all('task') | plural: 'task'}." }] });
    expect(as({ kind: "human", id: "u:v", roles: [] })).toMatch(/One task\./);
  });
});

describe("a document that already has a home, rows or glances", () => {
  const designed = {
    ...plain,
    kinds: { ...plain.kinds, dish: { ...plain.kinds["dish"]!, glance: ["course"] } },
    views: { home: [{ headline: "Thursday at Diana's" }, { list: "all('dish')", as: "row" }], moment: { row: [{ headline: "{at | time} · {name}" }] } },
  } as GraviewDocument;
  const { edits } = composeDesign(designed);

  it("keeps them: only what is missing is proposed", () => {
    expect(homeFromDeclaration(designed)).toBeUndefined();
    expect(rowFromDeclaration(designed, "moment")).toBeUndefined();
    expect(glanceFromDeclaration(designed, "dish")).toBeUndefined();
    expect(edits.some((edit) => edit.op === "set-home")).toBe(false);
    expect(of(edits, "set-view", "moment")).toBeUndefined();
    expect(of(edits, "set-glance", "dish")).toBeUndefined();
    expect(edits).toContainEqual({ op: "set-glance", kind: "moment", fields: ["at", "who"] });
    expect(of(edits, "set-view", "dish")).toBeDefined();
  });
});

describe("a TypeScript app", () => {
  it("is proposed nothing for the installation's own kinds", () => {
    const installation = declareInstallation({ roles: ["owner"], admin: "owner" });
    const chore = defineNode("chore", { fields: z.object({ name: z.string(), due: z.string().datetime().optional(), status: z.enum(["todo", "done"]) }), label: (node: { name: string }) => node.name } as never);
    const app = defineApp({ name: "Chores", schema: createSchema([chore, ...installation.kinds] as never), mutations: [], modules: installation.modules } as never);
    const kinds = composeDesign(app as never).edits.map((edit) => (edit as { kind?: string }).kind).filter(Boolean);
    expect(kinds).toContain("chore");
    expect(kinds.filter((kind) => kind === "user" || kind === "invitation")).toEqual([]);
  });
});

describe("the words a host composes with", () => {
  it("are on the public entry @graview/core/compose, which the package exports", () => {
    const exported = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).exports as Record<string, { default?: string }>;
    expect(exported["./compose"]?.default).toBe("./dist/compose.js");
    expect(typeof entry.nounWords).toBe("function");
    expect(typeof entry.pluralWords).toBe("function");
    expect(entry.nounWords(plain.kinds, "moment")).toBe("schedule item");
    expect(entry.pluralWords(plain.kinds, "moment")).toBe("schedule");
    // What a host holds the entry to: docs/stability.md names them with it.
    const stability = readFileSync(new URL("../../../../docs/stability.md", import.meta.url), "utf8");
    expect(stability).toMatch(/`@graview\/core\/compose`[^\n]*`nounWords\(kinds, kind\)`[^\n]*`pluralWords\(kinds, kind\)`/);
  });
});
