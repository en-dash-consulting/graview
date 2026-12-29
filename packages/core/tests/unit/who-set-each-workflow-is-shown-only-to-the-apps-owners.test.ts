import { describe, expect, it } from "vitest";
import { compileDocument, instantiateTemplate } from "../../src/check.js";
import { declarationSeenBy, keepsTheDeclaration } from "../../src/declaration-seen.js";
import { serializeCompiled, type GraviewDocument } from "../../src/document/index.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { documentOwnersOf, seesWorkflowSetters, withoutWorkflowSetters, workflowSettersSeenBy, workflowsSetBy } from "../../src/workflows.js";

/**
 * WHO SET EACH WORKFLOW IS SHOWN ONLY TO THE APP'S OWNERS: an app that keeps
 * nothing from anybody hands every seat its declaration, and each read of
 * it a seat is handed says who set a workflow only to the app's owners and
 * the host's own system — a member, a member who may change every record
 * and a visitor read the workflow without it, and so does a new app made
 * from it as a template.
 */
const SETTER = { id: "acct_setter_7f3a", name: "rowan.setter", roles: ["owner"] };

const chores = {
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  kinds: {
    chore: { noun: "chore", plural: "chores", label: "{title}", fields: { title: { type: "string", required: true }, done: { type: "boolean" } } },
  },
  acts: { "add-chore": { title: "Add a chore", creates: "chore" } },
  roles: ["owner", "editor", "member"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: "*", kinds: "*" },
      { roles: ["member"], mutations: ["add-chore"] },
    ],
  },
  workflows: {
    tidy: { title: "Set aside what is done", when: [{ every: "day 03:00" }], runsAs: "member", steps: [{ act: "archive-chore", over: { kind: "chore", where: "done" } }], setBy: SETTER },
    weekly: { title: "A weekly chore", when: [{ every: "monday 09:00" }], steps: [{ act: "add-chore", args: { title: "Water the plants" } }] },
  },
} as unknown as GraviewDocument;

/** The same app with no policy: every member keeps it, and nothing is kept from a visitor. */
const open = (() => {
  const { policy: _policy, roles: _roles, workflows, ...rest } = chores as unknown as Record<string, unknown> & { workflows: Record<string, Record<string, unknown>> };
  const { runsAs: _runsAs, ...tidy } = workflows["tidy"]!;
  return { ...rest, name: "Open chores", workflows: { ...workflows, tidy } } as unknown as GraviewDocument;
})();

const owner: Principal = { kind: "human", id: "user:olu", roles: ["owner"] };
const editor: Principal = { kind: "human", id: "user:eda", roles: ["editor"] };
const member: Principal = { kind: "human", id: "user:mei", roles: ["member"] };
const signedOut: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const onTheLink: Principal = { kind: "human", id: "user:lin", roles: ["owner"], linkVisitor: true };
const system: Principal = { kind: "system", id: "host" };
const ownersAgent: Principal = { kind: "agent", id: "agent:helper", roles: ["owner"], onBehalfOf: { kind: "human", id: "user:olu", roles: ["owner"] } };

function storeOf(document: GraviewDocument): Store<AnySchema> {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
}

const store = storeOf(chores);
const openStore = storeOf(open);
const says = (value: unknown) => {
  const text = JSON.stringify(value);
  return text.includes(SETTER.id) || text.includes(SETTER.name);
};

describe("the declaration a seat reads", () => {
  it("is cut for nobody in this app: every seat reads every kind", () => {
    for (const seat of [member, signedOut, editor]) expect(Object.keys((declarationSeenBy(chores, store, seat) as { kinds: object }).kinds)).toEqual(["chore"]);
  });

  it("says who set a workflow to the app's owner and an agent acting for them", () => {
    for (const seat of [owner, ownersAgent]) {
      const seen = declarationSeenBy(chores, store, seat);
      expect(says(seen), seat.id).toBe(true);
      expect(seen).toBe(chores);
    }
  });

  it("says it to no member, no member who may change everything and no visitor", () => {
    for (const seat of [member, editor, signedOut, onTheLink]) {
      const seen = declarationSeenBy(chores, store, seat) as unknown as { workflows?: Record<string, Record<string, unknown>> };
      expect(says(seen), seat.id).toBe(false);
      // Where the seat is shown the workflows at all, each is as declared but for who set it.
      if (seen.workflows) expect(seen.workflows["tidy"]).toEqual({ title: "Set aside what is done", when: [{ every: "day 03:00" }], runsAs: "member", steps: [{ act: "archive-chore", over: { kind: "chore", where: "done" } }] });
    }
  });

  it("of an app with no policy, says it to each of its members and to no visitor", () => {
    for (const seat of [owner, member]) expect(says(declarationSeenBy(open, openStore, seat)), seat.id).toBe(true);
    for (const seat of [signedOut, onTheLink]) {
      const seen = declarationSeenBy(open, openStore, seat) as unknown as { kinds: object; workflows?: object };
      expect(Object.keys(seen.kinds), seat.id).toEqual(["chore"]);
      expect(says(seen), seat.id).toBe(false);
    }
  });

  it("of a store that holds no policy, says it to no visitor", () => {
    const compiled = compileDocument(open);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const bare = new Store<AnySchema>({ schema: (compiled.app as GraviewApp<AnySchema>).schema, mutations: [] });
    for (const seat of [signedOut, onTheLink]) {
      const seen = declarationSeenBy(open, bare, seat);
      expect(Object.keys((seen as unknown as { kinds: object }).kinds), seat.id).toEqual(["chore"]);
      expect(says(seen), seat.id).toBe(false);
    }
    expect(says(declarationSeenBy(open, bare, owner))).toBe(true);
  });

  it("says it to a seat handed the declaration whole only when it is an owner", () => {
    expect(keepsTheDeclaration(store, editor)).toBe(true);
    expect(says(declarationSeenBy(chores, store, editor))).toBe(false);
    expect(says(declarationSeenBy(chores, store, editor, { keeps: true }))).toBe(false);
    expect(says(declarationSeenBy(chores, store, member, { keeps: true }))).toBe(false);
  });

  it("takes the host's word on who is shown it", () => {
    expect(says(declarationSeenBy(chores, store, member, { keeps: true, seesSetters: true }))).toBe(true);
    expect(says(declarationSeenBy(chores, store, owner, { seesSetters: false }))).toBe(false);
  });

  it("compiles for each seat, and the app compiled from it says the setter to none of those it is kept from", () => {
    for (const seat of [owner, member, editor, signedOut]) {
      const seen = declarationSeenBy(chores, store, seat);
      const compiled = compileDocument(seen);
      expect(compiled.ok, seat.id).toBe(true);
      if (compiled.ok && seat !== owner) expect(says(serializeCompiled(compiled)), seat.id).toBe(false);
    }
  });

  it("keeps what the checker says of a setter for those shown it", () => {
    const beyond = { ...chores, workflows: { ...(chores as unknown as { workflows: object }).workflows, tidy: { ...(chores as unknown as { workflows: { tidy: object } }).workflows.tidy, setBy: { ...SETTER, roles: ["editor"] } } } } as unknown as GraviewDocument;
    const whole = compileDocument(beyond);
    expect(whole.ok && whole.findings.some((finding) => finding.code === "workflow-beyond-its-setter")).toBe(true);
    const asMember = compileDocument(declarationSeenBy(beyond, storeOf(beyond), member));
    expect(asMember.ok && asMember.findings.some((finding) => finding.code === "workflow-beyond-its-setter")).toBe(false);
  });
});

describe("the helpers every read goes through", () => {
  it("leave a declaration that names no setter as it is", () => {
    const none = withoutWorkflowSetters(chores) as unknown as GraviewDocument;
    expect(withoutWorkflowSetters(none)).toBe(none);
    expect(withoutWorkflowSetters({ name: "No workflows" })).toEqual({ name: "No workflows" });
  });

  it("judge each seat as the store's reading does", () => {
    const owners = documentOwnersOf(chores as unknown as Record<string, unknown>);
    expect([owner, ownersAgent, system].map((seat) => seesWorkflowSetters(seat, owners))).toEqual([true, true, true]);
    expect([member, editor, signedOut, onTheLink].map((seat) => seesWorkflowSetters(seat, owners))).toEqual([false, false, false, false]);
    expect(says(workflowSettersSeenBy(chores, owner))).toBe(true);
    expect(says(workflowSettersSeenBy(chores, member))).toBe(false);
  });

  it("are undone by a host's write-back: a workflow handed back unchanged keeps the setter it had", () => {
    const handedBack = withoutWorkflowSetters(chores) as unknown as Record<string, unknown>;
    const written = workflowsSetBy(chores as unknown as Record<string, unknown>, handedBack, editor);
    expect((written.document["workflows"] as Record<string, { setBy?: unknown }>)["tidy"]!.setBy).toEqual(SETTER);
  });
});

describe("a new app made from it as a template", () => {
  it("carries no setter of the app it was made from", () => {
    const template = { format: "graview-template", formatVersion: 1, id: "chores", version: 1, title: "Chores", pitch: "Who does what at home.", useCases: [], questions: [], setup: [], readme: "Chores.", screenshots: [], author: { workspace: "someone", name: "Someone" }, remixedFrom: null, license: "MIT", document: chores };
    const made = instantiateTemplate(template);
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    expect(says(made.document)).toBe(false);
    expect(says(made.template)).toBe(false);
    expect(says(serializeCompiled(made.compiled))).toBe(false);
  });
});
