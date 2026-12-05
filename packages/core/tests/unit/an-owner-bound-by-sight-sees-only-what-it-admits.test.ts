import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { describePlace } from "../../src/describe.js";
import { logSeenBy, refusalOf, Store, type AnySchema, type GraviewApp, type Policy, type Principal, type Sight } from "../../src/index.js";
import { editDocument } from "../../src/document/index.js";
import { answerSeenBy } from "../../src/seat.js";
import { search } from "../../src/search.js";
import { seesEveryRecord } from "../../src/seen.js";
import { OWNER_ROLE } from "../../src/rooms.js";

/**
 * AN OWNER BOUND BY SIGHT SEES ONLY WHAT IT ADMITS (Graview HQ
 * feature:f-sight-binds-the-owner).
 *
 * In a gift exchange the organizer runs the app and takes part: they must
 * not learn who drew whom, nor what was bought for them. A host gives its
 * owners a sight of every record (Graview Cloud appends one), and sights add
 * up, so a sight that keeps matches to each giver's own kept nothing from
 * the owner — a match the owner's agent drew between two other people was
 * found by the owner. `owner: "bound"` on a sight holds the owner to it: on
 * the kinds it names the owner sees only what such a sight admits, the
 * host's sight of everything and having made the record notwithstanding.
 */
const document = JSON.parse(readFileSync(new URL("../document/fixtures/gift-exchange.gdd.json", import.meta.url), "utf8"));
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app;

/** The sight a host hands every store for its owners, as Graview Cloud's room does: every kind the app declares. */
const withHostsOwnerSight = (policy: Policy): Policy => ({ ...policy, sees: [...(policy.sees ?? []), { roles: [OWNER_ROLE], kinds: ["participant", "match", "idea"] }] });

/** Olive runs the app and takes part; Ann and Bo take part. */
const olive: Principal = { kind: "human", id: "p_olive", roles: ["owner"] };
const ann: Principal = { kind: "human", id: "p_ann", roles: ["editor"] };
const bo: Principal = { kind: "human", id: "p_bo", roles: ["viewer"] };
/** The owner's agent, drawing for her. */
const olivesAgent: Principal = { kind: "agent", id: "agent:olive", onBehalfOf: olive };
const host: Principal = { kind: "system", id: "host" };

/** Olive's agent draws every match — Olive for Ann, Ann for Bo, Bo for Olive — and each giver notes a gift idea for the person they give to. */
function drawn(policy: Policy = withHostsOwnerSight(app.policy!)) {
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    policy,
    snapshot: {
      nodes: [
        { id: "p_olive", kind: "participant", name: "Olive" },
        { id: "p_ann", kind: "participant", name: "Ann" },
        { id: "p_bo", kind: "participant", name: "Bo" },
      ] as never,
      edges: [],
    },
  });
  for (const [giver, receiver, note] of [["p_olive", "p_ann", "Olive for Ann"], ["p_ann", "p_bo", "Ann for Bo"], ["p_bo", "p_olive", "Bo for Olive"]] as const) {
    store.apply({ name: "draw", args: { note, giver, receiver } }, { author: olivesAgent });
  }
  store.apply({ name: "note-idea", args: { title: "Scarf for Ann", giver: "p_olive", receiver: "p_ann" } }, { author: olive });
  store.apply({ name: "note-idea", args: { title: "Kite for Bo", giver: "p_ann", receiver: "p_bo" } }, { author: ann });
  store.apply({ name: "note-idea", args: { title: "Teapot for Olive", giver: "p_bo", receiver: "p_olive" } }, { author: host });
  return store;
}
const labels = (store: Store<AnySchema>, kind: string) => store.graph.allNodes().filter((node) => node.kind === kind).map((node) => (node as { note?: string; title?: string }).note ?? (node as { title?: string }).title).sort();
/** The same sights, none binding the owner: the framework's own over its talk kept as they are. */
const unboundSights = (): Sight[] => app.policy!.sees!.map((sight) => (sight.owner ? (({ owner: _owner, ...rest }) => rest)(sight) : sight));
const hidden = ["Ann for Bo", "Bo for Olive", "Kite for Bo", "Teapot for Olive"];

describe("an owner bound by sight sees only what it admits", () => {
  it("shows the owner their own match and idea through the store and seenBy, though the host's sight shows owners everything and their agent made every match", () => {
    const store = drawn();
    const matches = store.graph.allNodes().filter((node) => node.kind === "match");
    expect(matches.map((match) => store.sees(olive, match.id))).toEqual([true, false, false]);
    expect(labels(store.seenBy(olive), "match")).toEqual(["Olive for Ann"]);
    expect(labels(store.seenBy(olive), "idea")).toEqual(["Scarf for Ann"]);
    expect(store.seenBy(olive).graph.count("match")).toBe(1);
    // Their agent is held to it as they are.
    expect(labels(store.seenBy(olivesAgent), "match")).toEqual(["Olive for Ann"]);
    // Every other seat as before: a giver sees their own.
    expect(labels(store.seenBy(ann), "match")).toEqual(["Ann for Bo"]);
    expect(labels(store.seenBy(bo), "idea")).toEqual(["Teapot for Olive"]);
  });

  it("keeps the rest from the owner on find, names, a place, the log and an answer", () => {
    const store = drawn();
    const found = JSON.stringify([search(store, "for", { principal: olive }).hits, search(store, "for", { principal: olivesAgent }).hits]);
    expect(found).toContain("Olive for Ann");
    for (const label of hidden) expect(found).not.toContain(label);
    expect(store.resolveRef({ name: "match", kinds: ["match"] }, "Bo for Olive", olive).ok).toBe(false);
    const described = describePlace(store, olive, "matches", { app });
    expect(described.ok).toBe(true);
    if (described.ok) for (const label of hidden) expect(described.description.text).not.toContain(label);
    const log = JSON.stringify(logSeenBy(store, olive));
    expect(log).toContain("Olive for Ann");
    for (const label of hidden) expect(log).not.toContain(label);
    // A match the owner's agent draws between two others is not told back to the owner, nor to the agent.
    const made = store.apply({ name: "draw", args: { note: "Ann again for Bo", giver: "p_ann", receiver: "p_bo" } }, { author: olivesAgent });
    expect(JSON.stringify([answerSeenBy(store, olive, made).ops, answerSeenBy(store, olive, made).diff])).not.toContain("Ann again for Bo");
    expect(JSON.stringify(store.seenBy(olivesAgent).snapshot())).not.toContain("Ann again for Bo");
  });

  it("does not say who drew whom beside a change withheld: no people in its reads and writes, no id minted for it", () => {
    const store = drawn();
    // Each draw the owner may not see touches two people she sees; the withheld op names neither.
    const withheld = logSeenBy(store, olive).filter((op) => op.withheld === true);
    expect(withheld.length).toBeGreaterThan(0);
    for (const op of withheld) expect([op.reads, op.writes]).toEqual([[], []]);
    const made = store.apply({ name: "draw", args: { note: "Ann again for Bo", giver: "p_ann", receiver: "p_bo" } }, { author: olivesAgent });
    const answered = answerSeenBy(store, olivesAgent, made);
    expect([answered.reads, answered.writes, answered.diff?.touched]).toEqual([[], [], []]);
    expect(answered.minted?.filter((id) => id !== undefined)).toEqual([]);
    // Another participant is not told either: Ann sees her own match, not whom Bo gives to.
    for (const op of logSeenBy(store, ann).filter((one) => one.withheld === true)) expect([op.reads, op.writes]).toEqual([[], []]);
  });

  it("binds an agent acting for the owner whatever roles of its own it acts with", () => {
    const own = withHostsOwnerSight({ ...app.policy!, sees: [...app.policy!.sees!, { roles: "*", kinds: ["match"], own: true }] });
    const store = drawn(own);
    const assistant: Principal = { kind: "agent", id: "agent:assistant", roles: ["assistant"], onBehalfOf: olive };
    expect(labels(store.seenBy(olive), "match")).toEqual(["Olive for Ann"]);
    // Its own roles share none with the bound sights, and making the matches shows it none of them.
    expect(labels(store.seenBy(assistant), "match")).toEqual([]);
  });

  it("refuses the owner an act on a match they may not see, as one that names nothing", () => {
    const store = drawn();
    const theirs = store.graph.in("p_ann", "givenBy")[0]!.id;
    let refused: unknown;
    try {
      store.apply({ name: "remove-match", args: { id: theirs } }, { author: olive });
    } catch (error) {
      refused = refusalOf(error);
    }
    expect(refused).toBeDefined();
    expect(store.graph.getNode(theirs)).toBeDefined();
    // The host's own seat is not bound: it sees and removes every record.
    expect(labels(store.seenBy(host), "match")).toHaveLength(3);
    store.apply({ name: "remove-match", args: { id: theirs } }, { author: host });
    expect(store.graph.getNode(theirs)).toBeUndefined();
  });

  it("does not tell the owner it sees every match, so nothing is minted or dated past one it may not see", () => {
    const store = drawn();
    expect(seesEveryRecord(store, olive)("match")).toBe(false);
    expect(seesEveryRecord(store, olive)("participant")).toBe(true);
  });

  it("changes nothing without it: the host's sight shows the owner every match, and a sight that names the owner keeps none from them", () => {
    const unbound: Policy = { ...app.policy!, sees: unboundSights() };
    const store = drawn(withHostsOwnerSight(unbound));
    expect(labels(store.seenBy(olive), "match")).toHaveLength(3);
    expect(labels(store.seenBy(ann), "match")).toEqual(["Ann for Bo"]);
  });

  it("holds the owner to an `own` sight that binds them without showing what they made", () => {
    const own: Policy = withHostsOwnerSight({ ...app.policy!, sees: [{ roles: "*", kinds: ["participant"] }, { roles: "*", kinds: ["match", "idea"], own: true, owner: "bound" }] });
    const store = drawn(own);
    // Olive's own match joins her twice — as giver and receiver — and the rest she only made.
    expect(labels(store.seenBy(olive), "match")).toEqual(["Bo for Olive", "Olive for Ann"]);
    // Another seat still sees what it made.
    const made = store.apply({ name: "draw", args: { note: "Bo for Ann", giver: "p_bo", receiver: "p_ann" } }, { author: ann });
    expect(made).toBeDefined();
    expect(labels(store.seenBy(ann), "match")).toContain("Bo for Ann");
  });

  it("is said by graview check: bound, exempt, or shown nothing", () => {
    const codes = (sees: Policy["sees"]) => checkApp({ ...app, policy: { ...app.policy!, sees } } as GraviewApp<AnySchema>).findings.filter((finding) => finding.code.includes("owner")).map((finding) => `${finding.severity}:${finding.code}`);
    expect(codes(app.policy!.sees)).toEqual(["note:sight-binds-the-owner", "note:sight-binds-the-owner"]);
    const unbound = unboundSights();
    expect(codes(unbound)).toEqual(["warning:sight-owner-exempt", "warning:sight-owner-exempt"]);
    expect(codes([...app.policy!.sees!, { roles: ["owner"], kinds: ["match"] }])).toContain("warning:sight-skips-a-bound-owner");
    expect(codes([{ roles: "*", kinds: ["participant"] }, { roles: ["editor"], kinds: ["match", "idea"] }])).toEqual([]);
    // A sight for everybody names the owner too, said as a note.
    expect(codes([{ roles: "*", kinds: ["participant"] }, { roles: "*", kinds: ["match"], via: "givenBy" }])).toEqual(["note:sight-owner-exempt"]);
  });

  it("is said in a document and kept by an edit that adds or removes it", () => {
    const edited = editDocument(document, [
      { op: "remove-sight", roles: ["owner", "editor", "viewer"], kinds: ["match"], via: "givenBy", owner: "bound" },
      { op: "add-sight", roles: ["owner", "editor", "viewer"], kinds: ["match"], via: "givenBy", owner: "bound" },
    ]);
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.said.join(" ")).toContain("the app's owner held to it too");
      expect(edited.document.policy?.sees?.find((sight) => sight.kinds.includes("match"))).toMatchObject({ owner: "bound" });
    }
  });
});
