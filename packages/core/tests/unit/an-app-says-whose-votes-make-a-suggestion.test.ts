import "@graview/core/serving";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { suggest, suggestions, voteSuggestion } from "../../src/tidying.js";
import { bindSchema, createSchema, defineNode, nodeRef, Store, type AnySchema, type Author, type Policy, type Principal } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { changeBeyondItsMaker, editDocument } from "../../src/document/index.js";

/**
 * ONLY MEMBERS' VOTES MAKE A SUGGESTION, UNLESS THE APP COUNTS ITS LINK
 * VISITORS' (Graview HQ feature:f-link-visitor-votes-and-auto-accept). A
 * person signed in who came only by the app's link (`linkVisitor`) may still
 * vote, and their vote is kept and shown in the tally; it does not count
 * toward `tidying.autoAcceptAt` unless the app says `countVisitorVotes:
 * true`. Judged by the seat the host said cast the vote, so votes cast
 * before are judged the same way, and a member's vote counts as before.
 */
const vendor = defineNode("vendor", { fields: z.object({ label: z.string() }), edges: { supplies: { to: ["event"], description: "the events it supplies" } } });
const event = defineNode("event", { fields: z.object({ label: z.string() }) });
const schema = createSchema([vendor, event]);
const { defineMutation } = bindSchema(schema);
const supply = defineMutation("supply", {
  title: "Say a vendor supplies an event",
  subject: { kinds: ["vendor"], arg: "id" },
  connects: ["supplies"],
  input: z.object({ id: nodeRef(["vendor"]), event: nodeRef(["event"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "supplies", from: args.id, to: args.event });
  },
});
const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true };
const ria: Principal = { kind: "human", id: "ria", name: "Ria", roles: ["reader"] };
const rob: Principal = { kind: "human", id: "rob", name: "Rob", roles: ["reader"] };
/** Signed in, not a member, here by the app's link, holding the role the link gives. */
const lee: Principal = { kind: "human", id: "lee", name: "Lee", roles: ["reader"], linkVisitor: true };
const lou: Principal = { kind: "human", id: "lou", name: "Lou", roles: ["reader"], linkVisitor: true };
/** An agent acting for a link visitor. */
const leesAgent: Principal = { kind: "agent", id: "agent:lee", roles: ["reader"], onBehalfOf: lee };
const policy: Policy = { roles: ["keeper", "reader"], grants: [{ roles: ["keeper"], mutations: "*" }] };

const storeOf = (tidying: { autoAcceptAt: number; countVisitorVotes?: boolean }) =>
  new Store<AnySchema>({
    schema,
    mutations: [supply] as never,
    policy,
    tidying,
    snapshot: {
      nodes: [
        { id: "vendor:quill", kind: "vendor", label: "Quill Stationers" },
        { id: "event:gala", kind: "event", label: "Spring gala" },
      ] as never,
      edges: [],
    },
  });
const suggested = (store: Store<AnySchema>) => suggest(store, [{ name: "supply", args: { id: "vendor:quill", event: "event:gala" } }], { author: actor, lineage: { basis: "Quill printed the invitations", confidence: 0.4 } })!;
const made = (store: Store<AnySchema>) => store.graph.allEdges().length === 1;

describe("a link visitor's vote toward autoAcceptAt", () => {
  it("is kept and shown, and does not make the suggestion", () => {
    const store = storeOf({ autoAcceptAt: 2 });
    const op = suggested(store);
    voteSuggestion(store, op.id, "for", { author: lee });
    voteSuggestion(store, op.id, "for", { author: lou });
    expect(made(store)).toBe(false);
    expect(suggestions(store)[0]?.tally).toMatchObject({ for: 2 });
  });

  it("does not count through an agent acting for a link visitor either", () => {
    const store = storeOf({ autoAcceptAt: 2 });
    const op = suggested(store);
    voteSuggestion(store, op.id, "for", { author: ria });
    voteSuggestion(store, op.id, "for", { author: leesAgent });
    expect(made(store)).toBe(false);
  });

  it("does not count through an agent acting for an agent acting for a link visitor", () => {
    const store = storeOf({ autoAcceptAt: 2 });
    const op = suggested(store);
    voteSuggestion(store, op.id, "for", { author: ria });
    voteSuggestion(store, op.id, "for", { author: { kind: "agent", id: "agent:outer", roles: ["reader"], onBehalfOf: leesAgent } });
    expect(made(store)).toBe(false);
  });

  it("leaves members' votes counting as before", () => {
    const store = storeOf({ autoAcceptAt: 2 });
    const op = suggested(store);
    voteSuggestion(store, op.id, "for", { author: lee });
    voteSuggestion(store, op.id, "for", { author: ria });
    expect(made(store)).toBe(false);
    voteSuggestion(store, op.id, "for", { author: rob });
    expect(made(store)).toBe(true);
    // Only members are named as the voters that made it.
    const making = store.log.all().find((one) => one.lineage?.suggestion === op.id && one.vote === undefined);
    expect([...(making?.lineage?.voters ?? [])].sort()).toEqual(["ria", "rob"]);
  });

  it("counts a member's latest vote, cast after they were only on the link", () => {
    const store = storeOf({ autoAcceptAt: 1 });
    const op = suggested(store);
    voteSuggestion(store, op.id, "for", { author: lee });
    expect(made(store)).toBe(false);
    // Lee joins: their next vote is a member's.
    voteSuggestion(store, op.id, "for", { author: { ...lee, linkVisitor: undefined } as Principal });
    expect(made(store)).toBe(true);
  });

  it("counts where the app counts its link visitors' votes", () => {
    const store = storeOf({ autoAcceptAt: 2, countVisitorVotes: true });
    const op = suggested(store);
    voteSuggestion(store, op.id, "for", { author: lee });
    voteSuggestion(store, op.id, "for", { author: lou });
    expect(made(store)).toBe(true);
  });
});

const RSVP = JSON.parse(readFileSync(new URL("../document/fixtures/rsvp.gdd.json", import.meta.url), "utf8")) as Record<string, unknown>;

describe("tidying.countVisitorVotes in the declaration", () => {
  it("is compiled into the app, a boolean, and given back", () => {
    const result = compileDocument({ ...structuredClone(RSVP), tidying: { autoAcceptAt: 3, countVisitorVotes: true } });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.app.tidying).toEqual({ autoAcceptAt: 3, countVisitorVotes: true });
    expect(compileDocument({ ...structuredClone(RSVP), tidying: { autoAcceptAt: 3, countVisitorVotes: "yes" } }).ok).toBe(false);
  });

  it("is said by the checker to count toward nothing without autoAcceptAt", () => {
    const result = compileDocument({ ...structuredClone(RSVP), tidying: { countVisitorVotes: true } });
    expect(result.findings.map((f) => f.code)).toContain("check:tidying-visitor-votes-count-toward-nothing");
  });

  it("is set and taken away by set-app-tidying, said in words", () => {
    const on = editDocument(structuredClone(RSVP) as never, [{ op: "set-app-tidying", autoAcceptAt: 3, countVisitorVotes: true }]);
    expect(on.ok).toBe(true);
    if (!on.ok) return;
    expect(on.document.tidying).toEqual({ autoAcceptAt: 3, countVisitorVotes: true });
    expect(on.said.join(" ")).toContain("Votes from people who came by the app's link now count");
    const off = editDocument(on.document, [{ op: "set-app-tidying", countVisitorVotes: null }]);
    expect(off.ok && off.document.tidying).toEqual({ autoAcceptAt: 3 });
    expect(editDocument(structuredClone(RSVP) as never, [{ op: "set-app-tidying" }]).ok).toBe(false);
  });

  it("is the owner's to change, in an app with no policy too: a member may not let link visitors' votes count", () => {
    const { policy: _policy, forms: _forms, ...open } = structuredClone(RSVP);
    const before = { ...open, tidying: { autoAcceptAt: 2 } };
    const after = { ...before, tidying: { autoAcceptAt: 2, countVisitorVotes: true } };
    const member: Principal = { kind: "human", id: "mia", roles: ["planner"] };
    expect(changeBeyondItsMaker(before, after, member).map((one) => one.path)).toContain("tidying.countVisitorVotes");
    const withPolicy = { ...structuredClone(RSVP), tidying: { autoAcceptAt: 2 } };
    expect(changeBeyondItsMaker(withPolicy, { ...withPolicy, tidying: { autoAcceptAt: 2, countVisitorVotes: true } }, member).length).toBeGreaterThan(0);
  });
});
