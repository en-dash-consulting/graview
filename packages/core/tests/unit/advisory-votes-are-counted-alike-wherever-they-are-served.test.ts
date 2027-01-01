import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import "../../src/publishing.js";
import { suggest, suggestions, voteSuggestion } from "../../src/tidying.js";
import { bindSchema, createSchema, defineNode, logSeenBy, nodeRef, PUBLISH, Store, visitorsApart, voterApart, type AnySchema, type Author, type Policy, type Principal } from "../../src/index.js";
import { visitorAskerOf } from "../../src/permissions/policy.js";
import { archivedSeenBy } from "../../src/seat.js";

/*
 * ADVISORY VOTES ARE COUNTED ALIKE WHEREVER THEY ARE SERVED (Roadmap
 * f-votes-shared-seat). A host serves every signed-out visitor as one seat
 * and names the visitor behind it (`visitorKey`); each visitor's advisory
 * vote is kept under that key. A seat's view (`seenBy`, `logSeenBy`) and
 * the archive (`archivedSeenBy`) serve each vote as that voter's to the
 * voter and the host, and under one name of its own (`voterApart`) to
 * anybody else, so every surface counts the same votes, one a voter.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), done: z.boolean() }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Finish it",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["done"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { done: true });
  },
});
const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true };
const seat: Principal = { kind: "human", id: "anonymous", roles: ["reader"], shared: true };
const ann: Principal = { ...seat, visitorKey: "key-of-ann-7f3a" };
const ben: Principal = { ...seat, visitorKey: "key-of-ben-91c2" };
const cat: Principal = { ...seat, visitorKey: "key-of-cat-04d9" };
const host: Principal = { kind: "system", id: "host" };
const member: Principal = { kind: "human", id: "ria", roles: ["reader"] };
const names = (who: Principal) => [who.visitorKey!, visitorAskerOf(who)!];

const policies: Record<string, Policy | undefined> = {
  "with no policy": undefined,
  "with a policy and no sight": { roles: ["keeper", "reader"], grants: [{ roles: ["keeper"], mutations: "*" }] },
  "with a sight": { roles: ["keeper", "reader"], grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task"] }] },
};

function voted(policy: Policy | undefined) {
  const store = new Store<AnySchema>({
    schema,
    mutations: [finish] as never,
    ...(policy ? { policy } : {}),
    votes: { advisory: "visitors" },
    snapshot: { nodes: [{ id: "t1", kind: "task", label: "Book the hall", done: false }] as never, edges: [] },
  });
  const op = suggest(store, [{ name: "finish", args: { id: "t1" } }], { author: actor, lineage: { basis: "It was booked by phone", confidence: 0.5 } })!;
  voteSuggestion(store, op.id, "for", { author: ann });
  voteSuggestion(store, op.id, "against", { author: ben });
  voteSuggestion(store, op.id, "for", { author: cat });
  return { store, op };
}

describe.each(Object.entries(policies))("advisory votes %s", (_said, policy) => {
  it("are served to another visitor under a name that is not the voter's key", () => {
    const { store } = voted(policy);
    for (const read of [store.seenBy(ben).log.all(), logSeenBy(store as never, ben)]) {
      const text = JSON.stringify(read);
      for (const name of [...names(ann), ...names(cat)]) expect(text).not.toContain(name);
      const voters = read.flatMap((op) => (op.vote?.voter !== undefined ? [op.vote.voter] : []));
      expect(voters).toEqual([voterApart("key-of-ann-7f3a"), "key-of-ben-91c2", voterApart("key-of-cat-04d9")]);
    }
    // From any seq, and read again through the same names.
    for (const name of names(ann)) expect(JSON.stringify(store.seenBy(ben).log.opsFrom(0))).not.toContain(name);
    const served = logSeenBy(store as never, ben);
    expect(visitorsApart(ben, served)).toEqual(served);
  });

  it("are counted the same for every seat, and each visitor finds their own", () => {
    const { store } = voted(policy);
    const advisory = { for: 2, against: 1 };
    expect(suggestions(store, host)[0]!.tally).toEqual({ for: 0, against: 0, advisory });
    expect(suggestions(store, member)[0]!.tally).toEqual({ for: 0, against: 0, advisory });
    expect(suggestions(store, ann)[0]!.tally).toEqual({ for: 0, against: 0, mine: "for", advisory });
    expect(suggestions(store, ben)[0]!.tally).toEqual({ for: 0, against: 0, mine: "against", advisory });
    expect(suggestions(store, seat)[0]!.tally).toEqual({ for: 0, against: 0, advisory });
  });

  it("are served to the voter as their own, and to the host as kept", () => {
    const { store } = voted(policy);
    const toAnn = store.seenBy(ann).log.all().flatMap((op) => (op.vote ? [op.vote.voter] : []));
    expect(toAnn).toEqual(["key-of-ann-7f3a", voterApart("key-of-ben-91c2"), voterApart("key-of-cat-04d9")]);
    const toHost = store.seenBy(host).log.all().flatMap((op) => (op.vote ? [op.vote.voter] : []));
    expect(toHost).toEqual(["key-of-ann-7f3a", "key-of-ben-91c2", "key-of-cat-04d9"]);
    // A member, and the seat naming no visitor, are told no visitor's key.
    for (const other of [member, seat]) {
      const text = JSON.stringify(store.seenBy(other).log.all());
      for (const name of [...names(ann), ...names(ben), ...names(cat)]) expect(text).not.toContain(name);
    }
  });

  it("are named in the archive as a seat's view names them", () => {
    const { store } = voted(policy);
    const live = store.seenBy(ben).log.all();
    const length = store.log.length;
    const archive = store.compact(store.checkpoint({ seq: length })!);
    const archived = archivedSeenBy(store, archive, ben, { from: 0, to: length });
    expect(archived.ops.map((op) => op.vote?.voter)).toEqual(live.map((op) => op.vote?.voter));
  });
});

describe("advisory votes in an app that publishes", () => {
  it("are served to a reader whose view was made before the first vote under names of their own", () => {
    const policy: Policy = { roles: ["editor", "reader"], grants: [{ roles: ["editor"], mutations: "*" }] };
    const editor: Principal = { kind: "human", id: "pat", roles: ["editor"] };
    const store = new Store<AnySchema>({
      schema,
      mutations: [finish] as never,
      policy,
      publishing: { mode: "on-publish", working: ["editor"] },
      votes: { advisory: "visitors" },
      snapshot: { nodes: [{ id: "t1", kind: "task", label: "Book the hall", done: false }] as never, edges: [] },
    });
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    // Ben's view is made while no visitor has done anything.
    expect(JSON.stringify(store.seenBy(ben).log.all())).not.toContain("key-of");
    const op = suggest(store, [{ name: "finish", args: { id: "t1" } }], { author: actor, lineage: { basis: "It was booked by phone", confidence: 0.5 } })!;
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    voteSuggestion(store, op.id, "for", { author: ann });
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    const toBen = store.seenBy(ben).log.all();
    for (const name of names(ann)) expect(JSON.stringify(toBen)).not.toContain(name);
    expect(toBen.flatMap((one) => (one.vote ? [one.vote.voter] : []))).toEqual([voterApart("key-of-ann-7f3a")]);
    expect(store.seenBy(ann).log.all().flatMap((one) => (one.vote ? [one.vote.voter] : []))).toEqual(["key-of-ann-7f3a"]);
  });
});
