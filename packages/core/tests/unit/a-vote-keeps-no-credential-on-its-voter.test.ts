import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { acceptSuggestion, declineSuggestion, suggest, voteSuggestion } from "../../src/tidying.js";
import { bindSchema, createSchema, defineNode, nodeRef, Store, VOTE_SUGGESTION, type AnySchema, type Author, type Operation, type Policy, type Principal } from "../../src/index.js";

/**
 * A VOTE KEEPS NO CREDENTIAL ON ITS VOTER (Graview HQ
 * feature:f-credential-follow-ups). The record a request was let in by
 * (`Principal.credential`) is the host's to hand the store for that request
 * alone; an op keeps everything of its author but that. A vote on a
 * suggestion is made by the tidying module rather than the store's own act
 * path, so it is held here on its own: by a vote, Accept and Decline, a raw
 * call, a seat acting for another, an advisory visitor's vote, and the
 * change a vote's standing makes the actor accept, whose lineage names who
 * voted.
 */
const vendor = defineNode("vendor", { fields: z.object({ label: z.string() }), edges: { supplies: { to: ["event"], description: "the events it supplies" } } });
const event = defineNode("event", { fields: z.object({ label: z.string() }) });
const grant = defineNode("agent-grant", { fields: z.object({ label: z.string() }) });
const schema = createSchema([vendor, event, grant]);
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
const policy: Policy = { roles: ["keeper", "reader"], grants: [{ roles: ["keeper"], mutations: "*" }], credentials: ["agent-grant"] };
const quill = { name: "supply", args: { id: "vendor:quill", event: "event:gala" } };

const CREDENTIALS = ["agent-grant:ria", "agent-grant:sam", "agent-grant:claude", "agent-grant:shared"];
const ria: Principal = { kind: "human", id: "ria", roles: ["reader"], credential: "agent-grant:ria" };
const sam: Principal = { kind: "human", id: "sam", roles: ["reader"], credential: "agent-grant:sam" };
const claudeForSam: Principal = { kind: "agent", id: "claude", roles: ["reader"], credential: "agent-grant:claude", onBehalfOf: sam };
const stranger: Principal = { kind: "human", id: "anonymous", roles: ["reader"], shared: true, visitorKey: "cookie-a", credential: "agent-grant:shared" };

const storeOf = (options: { readonly autoAcceptAt?: number } = {}) =>
  new Store<AnySchema>({
    schema,
    mutations: [supply] as never,
    policy,
    now: () => "2026-12-20T09:00:00.000Z",
    votes: { advisory: "visitors" },
    ...(options.autoAcceptAt !== undefined ? { tidying: { autoAcceptAt: options.autoAcceptAt } } : {}),
    snapshot: {
      nodes: [
        { id: "vendor:quill", kind: "vendor", label: "Quill Stationers" },
        { id: "event:gala", kind: "event", label: "Spring gala" },
        ...CREDENTIALS.map((id) => ({ id, kind: "agent-grant", label: id })),
      ] as never,
      edges: [],
    },
  });
const suggested = (store: Store<AnySchema>) => suggest(store, [quill], { author: actor, lineage: { basis: "Quill printed the invitations", confidence: 0.4 } })!;
const votes = (store: Store<AnySchema>): Operation[] => store.log.all().filter((one) => one.vote !== undefined);
/** No credential anywhere in what the log keeps of these ops. */
const keepsNone = (ops: readonly Operation[]) => {
  expect(ops.length).toBeGreaterThan(0);
  for (const credential of CREDENTIALS) expect(JSON.stringify(ops)).not.toContain(credential);
};

describe("a vote keeps no credential on its voter", () => {
  it("by a vote, Accept, Decline and a raw call", () => {
    const store = storeOf();
    const one = suggested(store);
    voteSuggestion(store, one.id, "for", { author: ria });
    voteSuggestion(store, one.id, "against", { author: sam });
    store.applyAll([{ name: VOTE_SUGGESTION, args: { suggestion: one.id, vote: null } }], { author: sam });
    keepsNone(votes(store));
    expect(votes(store).map((op) => op.author.id)).toEqual(["ria", "sam", "sam"]);
    const declining = storeOf();
    declineSuggestion(declining, suggested(declining).id, { author: ria });
    keepsNone(declining.log.all().filter((op) => op.author.id === "ria"));
    const accepting = storeOf();
    acceptSuggestion(accepting, suggested(accepting).id, { author: { ...ria, roles: ["keeper"] } });
    keepsNone(accepting.log.all().filter((op) => op.author.id === "ria"));
  });

  it("by a seat acting for another, keeping the person it acts for without theirs", () => {
    const store = storeOf();
    const one = suggested(store);
    voteSuggestion(store, one.id, "for", { author: claudeForSam });
    keepsNone(votes(store));
    expect(votes(store)[0]!.author).toMatchObject({ id: "claude", onBehalfOf: { id: "sam" } });
  });

  it("by a visitor whose vote the host keeps advisory, still counted as that visitor's", () => {
    const store = storeOf();
    const one = suggested(store);
    voteSuggestion(store, one.id, "for", { author: stranger });
    keepsNone(votes(store));
    expect(votes(store)[0]!.vote).toMatchObject({ advisory: true });
  });

  it("in the change a vote's standing makes the actor accept, whose lineage names who voted", () => {
    const store = storeOf({ autoAcceptAt: 2 });
    const one = suggested(store);
    voteSuggestion(store, one.id, "for", { author: ria });
    voteSuggestion(store, one.id, "for", { author: sam });
    const accepted = store.log.all().filter((op) => op.lineage?.suggestion === one.id);
    expect(accepted.length).toBeGreaterThan(0);
    keepsNone([...votes(store), ...accepted]);
  });
});
