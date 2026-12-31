import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type Author, type GraviewApp, type Policy, type Principal } from "../../src/index.js";
import { NOT_MADE_BY_VOTES, propose, suggest, voteSuggestion, whyNotMadeByVotes } from "../../src/tidying.js";
import { workflowSeat, type AppWorkflows } from "../../src/workflows.js";

/*
 * Security and reliability fixes.
 */

const FAR = "@nick/house/house:h1";
const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR: Principal = { kind: "human", id: "u:editor", name: "Ed", roles: ["editor"] };
const RHEA: Principal = { kind: "human", id: "u:rhea", name: "Rhea", roles: ["reader"] };
const RORY: Principal = { kind: "human", id: "u:rory", name: "Rory", roles: ["reader"] };
const PAM: Principal = { kind: "human", id: "u:pam", name: "Pam", roles: ["proposer"] };

const app = (() => {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Desk",
    kinds: {
      note: {
        label: "{name}",
        fields: { name: { type: "string", required: true }, target: { type: "string" } },
        edges: { about: { to: ["@*"], cardinality: "one" }, next: { to: ["note"], cardinality: "one" } },
      },
    },
    acts: { "add-note": { title: "Add a note", creates: "note" } },
    roles: ["owner", "editor", "helper", "reader", "proposer"],
    policy: {
      grants: [
        { roles: ["owner"], mutations: "*" },
        { roles: ["editor"], mutations: "*" },
        { roles: ["helper"], mutations: "*" },
        { roles: ["proposer"], mutations: [], propose: "*" },
      ],
      sees: [{ roles: "*", kinds: ["note"] }],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
})();

const KEEP = { title: "Keep the link", when: [{ every: "day 18:00" }], runsAs: "editor", steps: [] };
const setBy = (who: Principal) => ({ id: who.id, name: who.name, mark: "a1b2", roles: [...(who.roles ?? [])] });
const workflowsSetBy = (who: Principal): AppWorkflows => ({ keep: { ...KEEP, setBy: setBy(who) } as never });

function storeOf(options: { workflows?: AppWorkflows; policy?: Policy; countVisitorVotes?: boolean; from?: Store<AnySchema>; seatNow?: (seat: Principal) => Principal | undefined } = {}) {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    policy: options.policy ?? app.policy!,
    tidying: { autoAcceptAt: 2, ...(options.countVisitorVotes ? { countVisitorVotes: true } : {}) },
    ...(options.workflows ? { workflows: options.workflows } : {}),
    ...(options.seatNow ? { seatNow: options.seatNow } : {}),
    ...(options.from ? { snapshot: options.from.graph.snapshot(), log: options.from.log.all() as never } : {}),
  });
}

function withNote(store: Store<AnySchema>): string {
  store.apply({ name: "add-note", args: { name: "Look at it" } }, { author: OWNER });
  return (store.graph.nodesOfKind("note" as never)[0] as unknown as { id: string }).id;
}

const about = (store: Store<AnySchema>, note: string) => (store.graph.getNode(note) as Record<string, unknown> | undefined)?.["about"] ?? null;
const twoVotes = (store: Store<AnySchema>, id: string, voters: readonly Principal[] = [RHEA, RORY]) => {
  for (const voter of voters) voteSuggestion(store, id, "for", { author: voter });
};
const declineOf = (store: Store<AnySchema>, id: string) => store.log.all().find((op) => op.undoes === id);
const workflowSuggests = (store: Store<AnySchema>, author: Author, note: string, args: Record<string, unknown> = { about: FAR }) =>
  suggest(store, [{ name: "edit-note", args: { id: note, ...args } }], { author, lineage: { basis: "It is about the house", confidence: 0.5, run: "workflow:keep:1", actor: "workflow:keep" } })!;
const hostSays = (now: Readonly<Record<string, readonly string[] | undefined>>) => (seat: Principal): Principal | undefined => {
  if (!seat.id || !Object.hasOwn(now, seat.id)) return seat;
  const roles = now[seat.id];
  return roles === undefined ? undefined : { ...seat, roles: [...roles] };
};

describe("holds case 2.1 through memory", () => {
  it("holds case 2.2 through memory", () => {
    const store = storeOf({ seatNow: hostSays({ "u:pam": [] }) });
    const note = withNote(store);
    const op = propose(store, PAM, [{ name: "edit-note", args: { id: note, target: "first" } }])!;
    twoVotes(store, op.id);
    expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBeUndefined();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("holds case 2.3 through memory", () => {
    const store = storeOf({ seatNow: hostSays({ "u:pam": undefined }) });
    const note = withNote(store);
    const op = propose(store, PAM, [{ name: "edit-note", args: { id: note, target: "first" } }])!;
    twoVotes(store, op.id);
    expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBeUndefined();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
    expect(whyNotMadeByVotes(store, op.id, OWNER)).toContain("may no longer act");
  });

  it("holds case 2.4 through memory", () => {
    const asked: string[] = [];
    const seatNow = (seat: Principal) => (asked.push(seat.id ?? ""), hostSays({ "u:pam": [] })(seat));
    const store = storeOf({ seatNow });
    const note = withNote(store);
    const agent: Principal = { kind: "agent", id: "agent:pams", name: "Pam's helper", roles: ["proposer"], onBehalfOf: PAM };
    const op = propose(store, agent, [{ name: "edit-note", args: { id: note, target: "first" } }])!;
    twoVotes(store, op.id);
    expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBeUndefined();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
    expect(asked).toContain("u:pam");
    expect(asked).not.toContain("agent:pams");
  });

  it("holds case 2.5 through memory", () => {
    for (const store of [storeOf({ seatNow: hostSays({ "u:pam": ["proposer"] }) }), storeOf()]) {
      const note = withNote(store);
      const op = propose(store, PAM, [{ name: "edit-note", args: { id: note, target: "first" } }])!;
      twoVotes(store, op.id);
      expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBe("first");
    }
  });

  it("holds case 2.6 through memory", () => {
    const store = storeOf({ workflows: workflowsSetBy(OWNER), seatNow: hostSays({ "u:owner": ["editor"] }) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("holds case 2.7 through memory", () => {
    const store = storeOf({ workflows: workflowsSetBy(EDITOR), seatNow: hostSays({ "u:editor": undefined }) });
    const note = withNote(store);
    const op = suggest(store, [{ name: "connect-note-next", args: { id: note, to: note } }], { author: workflowSeat({ name: "keep", ...KEEP }, setBy(EDITOR)), lineage: { basis: "It follows itself", confidence: 0.5, actor: "workflow:keep" } })!;
    twoVotes(store, op.id);
    expect(store.graph.out(note, "next")).toEqual([]);
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("holds case 2.8 through memory", () => {
    const store = storeOf({ workflows: workflowsSetBy(OWNER), seatNow: hostSays({ "u:owner": ["owner"] }) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBe(FAR);
  });
});
