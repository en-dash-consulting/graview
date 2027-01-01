import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type Author, type GraviewApp, type Policy, type Principal } from "../../src/index.js";
import { acceptSuggestion, NOT_MADE_BY_VOTES, propose, suggest, suggestions, voteSuggestion, whyNotMadeByVotes } from "../../src/tidying.js";
import { workflowAuthor, workflowSeat, type AppWorkflows } from "../../src/workflows.js";

/*
 * A SUGGESTION ACCEPTED BY ITS VOTES (`tidying.autoAcceptAt`) LANDS AS ITS
 * AUTHOR MAY ACT NOW: judged by the author's grant and sight as they stand
 * when the votes reach it, and for a workflow's, by who set the workflow as
 * it is declared now, what the change links in another app included. One
 * that may not be made is declined in one sentence for everybody, and the
 * owner is told why. A person accepting by hand is judged as themselves.
 */

const FAR = "@nick/house/house:h1";
const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR: Principal = { kind: "human", id: "u:editor", name: "Ed", roles: ["editor"] };
const RHEA: Principal = { kind: "human", id: "u:rhea", name: "Rhea", roles: ["reader"] };
const RORY: Principal = { kind: "human", id: "u:rory", name: "Rory", roles: ["reader"] };
const LEE: Principal = { kind: "human", id: "u:lee", name: "Lee", roles: ["reader"], linkVisitor: true };
const LOU: Principal = { kind: "human", id: "u:lou", name: "Lou", roles: ["reader"], linkVisitor: true };
const PAM: Principal = { kind: "human", id: "u:pam", name: "Pam", roles: ["proposer"] };
const HELPER: Author = { kind: "agent", id: "agent:helper", name: "Helper", automated: true, roles: ["helper"] } as Author;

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

/** Without the helper's grant, or the proposer's: what a narrowed grant leaves. */
const narrowed = (policy: Policy): Policy => ({ ...policy, grants: policy.grants.filter((grant) => !grant.roles.includes("helper") && !grant.roles.includes("proposer")) });

function storeOf(options: { workflows?: AppWorkflows; policy?: Policy; countVisitorVotes?: boolean; from?: Store<AnySchema> } = {}) {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    policy: options.policy ?? app.policy!,
    tidying: { autoAcceptAt: 2, ...(options.countVisitorVotes ? { countVisitorVotes: true } : {}) },
    ...(options.workflows ? { workflows: options.workflows } : {}),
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

describe("a suggestion accepted by its votes", () => {
  it("lands as its author may act now", () => {
    const store = storeOf();
    const note = withNote(store);
    const op = suggest(store, [{ name: "edit-note", args: { id: note, target: "the house" } }], { author: HELPER, lineage: { basis: "It names the house", confidence: 0.5 } })!;
    twoVotes(store, op.id);
    const made = store.log.all().find((one) => one.lineage?.suggestion === op.id && one.vote === undefined && one.undoes === undefined);
    expect(made?.author.id).toBe("agent:helper");
    expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBe("the house");
  });

  it("is declined in a sentence when its author lost the grant while it waited, and the owner is told why", () => {
    const before = storeOf();
    const note = withNote(before);
    const op = suggest(before, [{ name: "edit-note", args: { id: note, target: "the house" } }], { author: HELPER, lineage: { basis: "It names the house", confidence: 0.5 } })!;
    const store = storeOf({ from: before, policy: narrowed(app.policy!) });
    twoVotes(store, op.id);
    expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBeUndefined();
    expect(suggestions(store).map((one) => one.id)).not.toContain(op.id);
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
    expect(whyNotMadeByVotes(store, op.id, OWNER)).not.toBe(NOT_MADE_BY_VOTES);
    expect(whyNotMadeByVotes(store, op.id, OWNER)).toMatch(/permit/i);
    expect(whyNotMadeByVotes(store, op.id, RHEA)).toBe(NOT_MADE_BY_VOTES);
  });

  it("declined by its votes, holds its author to nothing once they may make it again", () => {
    const before = storeOf();
    const note = withNote(before);
    const op = suggest(before, [{ name: "edit-note", args: { id: note, target: "the house" } }], { author: HELPER, lineage: { basis: "It names the house", confidence: 0.5 } })!;
    const store = storeOf({ from: before, policy: narrowed(app.policy!) });
    twoVotes(store, op.id);
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
    const again = storeOf({ from: store });
    expect(whyNotMadeByVotes(again, op.id, OWNER)).toContain("suggested again");
    const next = suggest(again, [{ name: "edit-note", args: { id: note, target: "the house" } }], { author: HELPER, lineage: { basis: "It names the house", confidence: 0.5 } })!;
    twoVotes(again, next.id);
    expect((again.graph.getNode(note) as Record<string, unknown>)["target"]).toBe("the house");
  });

  it("waits again when the owner takes back the vote that declined it", () => {
    const before = storeOf();
    const note = withNote(before);
    const op = suggest(before, [{ name: "edit-note", args: { id: note, target: "the house" } }], { author: HELPER, lineage: { basis: "It names the house", confidence: 0.5 } })!;
    const store = storeOf({ from: before, policy: narrowed(app.policy!) });
    voteSuggestion(store, op.id, "for", { author: RHEA });
    const last = voteSuggestion(store, op.id, "for", { author: RORY });
    expect(suggestions(store).map((one) => one.id)).not.toContain(op.id);
    store.undo(last.batch, { author: OWNER });
    expect(suggestions(store).map((one) => one.id)).toContain(op.id);
  });

  it("from a person, lands while they may still propose it, and is declined once they may not", () => {
    const store = storeOf();
    const note = withNote(store);
    const first = propose(store, PAM, [{ name: "edit-note", args: { id: note, target: "first" } }])!;
    const second = propose(store, PAM, [{ name: "edit-note", args: { id: note, name: "Renamed" } }])!;
    twoVotes(store, first.id);
    expect((store.graph.getNode(note) as Record<string, unknown>)["target"]).toBe("first");
    const later = storeOf({ from: store, policy: narrowed(app.policy!) });
    twoVotes(later, second.id);
    expect((later.graph.getNode(note) as Record<string, unknown>)["name"]).toBe("Look at it");
    expect(declineOf(later, second.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("from a workflow a member who is not the owner set, is declined where it would link another app, and only the owner reads the address", () => {
    const store = storeOf({ workflows: workflowsSetBy(EDITOR) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(EDITOR)), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
    expect(declineOf(store, op.id)?.intent).not.toContain("@nick");
    expect(whyNotMadeByVotes(store, op.id, OWNER)).toContain("reaches another app (@nick/house)");
    expect(whyNotMadeByVotes(store, op.id, EDITOR)).toBe(NOT_MADE_BY_VOTES);
  });

  it("from a workflow a member who is not the owner set, lands where it links within the app", () => {
    const store = storeOf({ workflows: workflowsSetBy(EDITOR) });
    const note = withNote(store);
    const op = suggest(store, [{ name: "connect-note-next", args: { id: note, to: note } }], { author: workflowSeat({ name: "keep", ...KEEP }, setBy(EDITOR)), lineage: { basis: "It follows itself", confidence: 0.5, actor: "workflow:keep" } })!;
    twoVotes(store, op.id);
    expect(store.graph.out(note, "next").map((node) => node.id)).toEqual([note]);
  });

  it("from a workflow that runs as the app's own actor, is declined where a member who is not the owner set it", () => {
    const workflows: AppWorkflows = { keep: { title: "Keep the link", steps: [], setBy: setBy(EDITOR) } as never };
    const store = storeOf({ workflows });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowAuthor({ name: "keep", title: "Keep the link" }), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("from a workflow the owner set, still lands, linking another app", () => {
    const store = storeOf({ workflows: workflowsSetBy(OWNER) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBe(FAR);
    expect(declineOf(store, op.id)).toBeUndefined();
    // The declaration's own, which no seat set, lands too.
    const own = storeOf({ workflows: { keep: { title: "Keep the link", steps: [] } as never } });
    const ownNote = withNote(own);
    const owned = workflowSuggests(own, workflowAuthor({ name: "keep", title: "Keep the link" }), ownNote);
    twoVotes(own, owned.id);
    expect(about(own, ownNote)).toBe(FAR);
  });

  it("from a workflow, is known by the run its lineage names, whoever the host ran it as", () => {
    const store = storeOf({ workflows: workflowsSetBy(EDITOR) });
    const note = withNote(store);
    const op = workflowSuggests(store, { kind: "system", id: "host:scheduler", name: "Scheduler", automated: true } as Author, note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("from a workflow set again since it suggested, is declined", () => {
    const store = storeOf({ workflows: workflowsSetBy(OWNER) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, { mark: "ffff" }), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(whyNotMadeByVotes(store, op.id, OWNER)).toContain("set again");
  });

  it("from a workflow that is no longer declared, is declined", () => {
    const store = storeOf({ workflows: {} });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)?.intent).toBe(NOT_MADE_BY_VOTES);
  });

  it("from a workflow, waits for a person where the store was not told who set it and it would link another app", () => {
    const store = storeOf();
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), note);
    twoVotes(store, op.id);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)).toBeUndefined();
    expect(suggestions(store).map((one) => one.id)).toContain(op.id);
  });

  it("accepted by a person instead is judged as that person, as before", () => {
    const store = storeOf({ workflows: workflowsSetBy(EDITOR) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(EDITOR)), note);
    const accepted = acceptSuggestion(store, op.id, { author: OWNER });
    expect(about(store, note)).toBe(FAR);
    expect(accepted.ops.find((one) => one.mutation !== null)?.author.id).toBe("u:owner");
    // A reader who may not make it votes instead.
    const other = storeOf();
    const otherNote = withNote(other);
    const theirs = suggest(other, [{ name: "edit-note", args: { id: otherNote, target: "x" } }], { author: HELPER, lineage: { basis: "x", confidence: 0.5 } })!;
    const answer = acceptSuggestion(other, theirs.id, { author: RHEA });
    expect(answer.ops.some((one) => one.vote !== undefined)).toBe(true);
    expect((other.graph.getNode(otherNote) as Record<string, unknown>)["target"]).toBeUndefined();
  });

  it("counts link visitors' votes toward nothing unless the app counts them", () => {
    const store = storeOf({ workflows: workflowsSetBy(OWNER) });
    const note = withNote(store);
    const op = workflowSuggests(store, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), note);
    twoVotes(store, op.id, [LEE, LOU]);
    expect(about(store, note)).toBeNull();
    expect(declineOf(store, op.id)).toBeUndefined();
    const counting = storeOf({ workflows: workflowsSetBy(OWNER), countVisitorVotes: true });
    const counted = withNote(counting);
    const theirs = workflowSuggests(counting, workflowSeat({ name: "keep", ...KEEP }, setBy(OWNER)), counted);
    twoVotes(counting, theirs.id, [LEE, LOU]);
    expect(about(counting, counted)).toBe(FAR);
  });
});
