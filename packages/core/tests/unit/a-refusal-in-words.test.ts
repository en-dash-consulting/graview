import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, nodeRef, permits, Store, z } from "../../src/index.js";

/**
 * A REFUSAL IN WORDS. Every act a salesperson may not take is struck
 * through with the policy's sentence, on both faces — and it read "Not
 * permitted: close-deal on a deal — sales-manager can.": the act by its
 * name and the role by its id, beside a button that says "Close the deal".
 */
const deal = defineNode("deal", { fields: z.object({ label: z.string(), stage: z.enum(["open", "closed"]) }), plural: "Deals" });
const schema = createSchema([deal]);
const { defineMutation } = bindSchema(schema);
const close = defineMutation("close-deal", {
  title: "Close the deal",
  subject: { kinds: ["deal"], arg: "id" },
  writes: ["stage"],
  input: z.object({ id: nodeRef(["deal"]) }),
  apply: (ctx, args) => void ctx.patchNode(args.id, { stage: "closed" }),
});

describe("the policy's refusal", () => {
  it("names the act by its title and the role in words", () => {
    const store = new Store({
      schema,
      mutations: [close],
      policy: { roles: ["sales-manager", "salesperson"], grants: [{ roles: ["sales-manager"], mutations: ["close-deal"] }] },
      snapshot: { nodes: [{ id: "d1", kind: "deal", label: "Chloé · Highlander", stage: "open" }] as never, edges: [] },
    });
    const verdict = store.permits({ name: "close-deal", args: { id: "d1" } }, { kind: "human", id: "priya", roles: ["salesperson"] });
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.refusal.message).toBe("Not permitted: “Close the deal” on a deal — a sales manager can.");
    // What the interface reads for its data stays the ids.
    expect(verdict.refusal.wouldNeed).toEqual(["sales-manager"]);
  });
});

/**
 * A REFUSAL NEVER TELLS YOU THAT YOU CAN. A signed-out visitor pressing a
 * button in a frame was refused with "Not permitted: “Answer the invitation”
 * on an invitation — an editor, an owner or a visitor can", and they were a
 * visitor: their own grant named their role, and asked for something they did
 * not have. Where a grant names the reader's role and does not reach this
 * call, the refusal says what it asks for instead.
 */
const invitation = defineNode("invitation", { fields: z.object({ label: z.string(), answer: z.enum(["yes", "no", "unsaid"]) }), plural: "Invitations" });
const guest = defineNode("guest", { fields: z.object({ label: z.string() }), plural: "Guests" });
const party = createSchema([invitation, guest]);
const partyActs = bindSchema(party);
const answer = partyActs.defineMutation("answer-invitation", {
  title: "Answer the invitation",
  subject: { kinds: ["invitation", "guest"], arg: "id" },
  writes: ["answer"],
  input: z.object({ id: nodeRef(["invitation", "guest"]) }),
  apply: (ctx, args) => void ctx.patchNode(args.id, { answer: "yes" } as never),
});
const visitor = { kind: "human", id: "anonymous", roles: ["visitor"], shared: true as const, visitorKey: "cookie-1" };
const member = { kind: "human", id: "inv-2", roles: ["visitor"] };
const partyStore = (grants: readonly object[]) =>
  new Store({
    schema: party,
    mutations: [answer],
    policy: { roles: ["editor", "owner", "visitor"], grants: grants as never },
    snapshot: {
      nodes: [
        { id: "inv-1", kind: "invitation", label: "Ann", answer: "unsaid" },
        { id: "inv-2", kind: "invitation", label: "Bo", answer: "unsaid" },
      ] as never,
      edges: [],
    },
  });
const ownGrants = [
  { roles: ["editor", "owner"], mutations: "*" },
  { roles: ["visitor"], mutations: ["answer-invitation"], self: true, describe: "A guest answers their own invitation." },
];
const refusalOf = (store: ReturnType<typeof partyStore>, principal: object, id = "inv-1") => {
  const verdict = store.permits({ name: "answer-invitation", args: { id } }, principal as never);
  if (verdict.ok) throw new Error("permitted");
  return verdict.refusal.message;
};

describe("a refusal to somebody whose own role a grant names", () => {
  it("says the grant asks for their own record, not that a visitor can", () => {
    expect(refusalOf(partyStore(ownGrants), member)).toBe("Not permitted: “Answer the invitation” on an invitation — only on your own record; an editor or an owner can. A guest answers their own invitation.");
    expect(partyStore(ownGrants).permits({ name: "answer-invitation", args: { id: "inv-2" } }, member as never).ok).toBe(true);
  });

  it("says a signed-out visitor has to sign in for a record of their own", () => {
    expect(refusalOf(partyStore(ownGrants), visitor)).toBe("Not permitted: “Answer the invitation” on an invitation — only on your own record, once you sign in; an editor or an owner can. A guest answers their own invitation.");
  });

  it("says every condition one grant asks for at once", () => {
    const store = partyStore([{ roles: ["visitor"], mutations: ["answer-invitation"], self: true, heldIn: { as: ["host"] } }]);
    expect(refusalOf(store, member)).toBe("Not permitted: “Answer the invitation” on an invitation — only on your own record and where you are a host of what it is on.");
  });

  it("says the role the reader's own grant asks them to hold, not one another grant asks", () => {
    const store = partyStore([
      { roles: ["editor"], mutations: ["answer-invitation"], heldIn: { as: ["owner"] } },
      { roles: ["visitor"], mutations: ["answer-invitation"], heldIn: { as: ["host"] } },
    ]);
    expect(refusalOf(store, member)).toBe("Not permitted: “Answer the invitation” on an invitation — only where you are a host of what it is on; an editor can.");
  });

  it("asks nobody to sign in only to say which kinds a grant is for", () => {
    const store = partyStore([{ roles: ["visitor"], mutations: ["answer-invitation"], kinds: ["invitation", "guest", "party"] }]);
    const verdict = store.permits({ name: "answer-invitation", args: { id: "nobody" } }, visitor as never);
    expect(verdict.ok ? "" : verdict.refusal.message).toBe("Not permitted: “Answer the invitation” — only on an invitation, a guest or a party.");
  });

  it("tells an agent its person's grant is not one it may use", () => {
    const agent = { kind: "agent", id: "helper", roles: ["editor"], onBehalfOf: member };
    expect(refusalOf(partyStore([{ roles: ["visitor"], mutations: ["answer-invitation"], self: true }]), agent)).toBe("Not permitted: “Answer the invitation” on an invitation — not for an agent acting for you.");
    expect(refusalOf(partyStore([{ roles: ["visitor"], mutations: ["answer-invitation"] }, { roles: ["owner"], mutations: ["answer-invitation"] }]), agent)).toBe("Not permitted: “Answer the invitation” on an invitation — not for an agent acting for you; an owner can.");
  });

  it("asks a signed-out visitor to sign in only for what needs it", () => {
    const store = partyStore([
      { roles: ["visitor"], mutations: ["answer-invitation"], self: true },
      { roles: ["visitor"], mutations: ["answer-invitation"], kinds: ["guest"] },
    ]);
    const verdict = store.permits({ name: "answer-invitation", args: { id: "nobody" } }, visitor as never);
    expect(verdict.ok ? "" : verdict.refusal.message).toBe("Not permitted: “Answer the invitation” — only on your own record, once you sign in; or on a guest.");
  });

  it("never names the role of the person an agent acts for as one that can", () => {
    const agent = { kind: "agent", id: "helper", roles: ["editor"], onBehalfOf: member };
    const message = refusalOf(partyStore(ownGrants), agent);
    expect(message).toBe("Not permitted: “Answer the invitation” on an invitation — not for an agent acting for you; an editor or an owner can. A guest answers their own invitation.");
  });

  it("says which kind a grant is held to where the call names no record it could read", () => {
    const store = partyStore([{ roles: ["editor", "owner"], mutations: "*" }, { roles: ["visitor"], mutations: ["answer-invitation"], kinds: ["invitation"] }]);
    const verdict = store.permits({ name: "answer-invitation", args: { id: "nobody" } }, visitor as never);
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.refusal.message).not.toMatch(/a visitor can/);
    expect(verdict.refusal.message).toBe("Not permitted: “Answer the invitation” — only on an invitation; an editor or an owner can.");
  });

  it("never names the reader's own role as one that can", () => {
    for (const grants of [ownGrants, [{ roles: ["editor", "owner"], mutations: "*" }, { roles: ["visitor"], mutations: ["answer-invitation"], kinds: ["invitation"] }]])
      for (const principal of [visitor, member])
        expect(partyStore(grants).permits({ name: "answer-invitation", args: { id: "nobody" } }, principal as never)).not.toMatchObject({ refusal: { message: expect.stringMatching(/a visitor can/) } });
  });
});

describe("a refusal where a grant to everyone asks for something", () => {
  const everyone = [{ roles: "*", mutations: ["answer-invitation"], self: true, describe: "A guest answers their own invitation." }];

  it("says what it asks of a member, never that no role can", () => {
    expect(refusalOf(partyStore(everyone), member)).toBe("Not permitted: “Answer the invitation” on an invitation — only on your own record. A guest answers their own invitation.");
  });

  it("asks a signed-out visitor to sign in, never that no role can", () => {
    expect(refusalOf(partyStore(everyone), visitor)).toBe("Not permitted: “Answer the invitation” on an invitation — sign in to do it. A guest answers their own invitation.");
    expect(refusalOf(partyStore([{ ...everyone[0], visitors: true }]), visitor)).toBe("Not permitted: “Answer the invitation” on an invitation — only on your own record, once you sign in. A guest answers their own invitation.");
  });
});

describe("a refusal of a derived act riding a grant that asks for the reader's own record", () => {
  const policy = { grants: [{ roles: "*" as const, mutations: ["make-note"], self: true }] };
  const reader = { kind: "human" as const, id: "u1", roles: ["member"] };
  const message = (subject: string) => {
    const verdict = permits(policy, reader, "edit-note", "note", ["make-note"], subject, {}, undefined, () => "somebody-else");
    return verdict.ok ? "permitted" : verdict.refusal.message;
  };

  it("says their own record, and that they made it, never that no role can", () => {
    expect(message("n1")).toBe("Not permitted: edit-note on a note — only on your own record, if you made it.");
    expect(message("u1")).toBe("Not permitted: edit-note on a note — only on what you made.");
  });

  it("blames no agent whose own roles reach the person's grant", () => {
    const grants = [{ roles: ["member"], mutations: ["make-note"], ownEnd: true }, { roles: ["owner"], mutations: ["edit-note"] }];
    const said = (who: object) => {
      const verdict = permits({ grants }, who as never, "edit-note", "note", ["make-note"], "n1", {}, undefined, () => "somebody-else");
      return verdict.ok ? "" : verdict.refusal.message;
    };
    expect(said({ kind: "agent", id: "helper", onBehalfOf: reader })).toBe(said(reader));
    expect(said(reader)).toBe("Not permitted: edit-note on a note — an owner can.");
  });

  it("says what the reader's own grant on the act itself asks, beside what they made", () => {
    const grants = [{ roles: "*" as const, mutations: ["make-note"] }, { roles: ["member"], mutations: ["edit-note"], self: true }];
    const verdict = permits({ grants }, reader, "edit-note", "note", ["make-note"], "n1", {}, undefined, () => "somebody-else");
    expect(verdict.ok ? "" : verdict.refusal.message).toBe("Not permitted: edit-note on a note — only on what you made; or on your own record.");
  });
});
