import { afterEach, describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, memorySubscriptions, personaKind, Store, z, type AnySchema, type GraviewApp, type Principal, type SubscriptionMatch } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { toDocument } from "../../src/document/index.js";
import { watchSubscriptions } from "../../src/subscriptions.js";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { ACT_AS, mentionablesOf, mentionsIn, messagesIn, reachedBy, registerMentionResolver, STOP_ACTING_AS, whomMentionReaches } from "../../src/rooms.js";

/*
 * CHAT NAMES MORE THAN PEOPLE, AND AN AGENT ACTS AS A PERSONA (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as). `@` offers the people, an
 * app's personas and any kind its author marks `mentionable`, each badged;
 * whom a mention reaches is a resolver's to say — a person that person, a
 * persona whoever acts as it now else its owner, a role its holders — and a
 * developer registers their own. A seat claims a persona as a lease, and
 * its posts say the persona and whose agent said them.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const role = defineNode("role", {
  fields: z.object({ name: z.string().min(1) }),
  edges: { holder: { to: ["user"], description: "who holds it", inverse: "the roles they hold" } },
  plural: "Roles",
  mentionable: true,
  label: (node) => node.name,
});
const vendor = defineNode("vendor", { fields: z.object({ name: z.string().min(1), email: z.string().optional() }), plural: "Vendors", mentionable: true, label: (node) => node.name });
const persona = personaKind();
const schema = createSchema([role, vendor, persona, ...installation.kinds]);

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora Quinn", roles: ["keeper"] };
const norasAgent: Principal = { kind: "agent", id: "agent:claude-nora", name: "Claude Code", roles: ["keeper"], onBehalfOf: nora };
const samsAgent: Principal = { kind: "agent", id: "agent:claude-sam", name: "Claude Code", roles: ["member"], onBehalfOf: sam };

function app(): GraviewApp<AnySchema> {
  return defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }), rooms: { household: { title: "Household" } } }) as never;
}

let clock = 0;
const at = () => `2026-12-16T10:${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock++ % 60).padStart(2, "0")}.000Z`;
function open(declared = app()) {
  clock = 0;
  return new Store<AnySchema>({
    schema: declared.schema,
    mutations: declared.mutations as never,
    policy: declared.policy,
    now: at,
    snapshot: {
      nodes: [
        { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
        { id: "user:nora", kind: "user", label: "Nora Quinn", email: "nora@home.test", roles: ["keeper"], status: "active" },
        { id: "role:on-call", kind: "role", name: "on-call" },
        { id: "vendor:bloom", kind: "vendor", name: "Bloom & Co" },
        { id: "persona:desk", kind: "persona", name: "Desk", rules: "Answers the household's questions." },
      ],
      edges: [
        { id: "e1", kind: "holder", from: "role:on-call", to: "user:sam" },
        { id: "e2", kind: "owner", from: "persona:desk", to: "user:nora" },
      ],
    } as never,
  });
}
const NOW = "2026-12-16T10:00:30.000Z";
const reach = (store: Store<AnySchema>, body: string) => {
  const known = mentionablesOf(store.graph as never, store.schema, { now: NOW });
  return reachedBy(mentionsIn(body, known), known).map((one) => (one.agent ? `agent ${one.id} for ${one.agent.for}` : one.id));
};

const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).forEach((one) => one()));

describe("what @ offers", () => {
  it("offers the people, then the personas, then each marked kind, each badged by what it is", () => {
    const store = open();
    expect(mentionablesOf(store.graph as never, store.schema, { now: NOW }).map((one) => `${one.group}: ${one.name} (${one.badge})`)).toEqual([
      "people: Sam (Person)",
      "people: Nora Quinn (Person)",
      "agents: Desk (Agent)",
      "Roles: on-call (Role)",
      "Vendors: Bloom & Co (Vendor)",
    ]);
  });
});

describe("whom a mention reaches", () => {
  it("reaches a person named, a persona's owner while nobody acts as it, and a role's holders", () => {
    const store = open();
    expect(reach(store, "@Nora Quinn, can you?")).toEqual(["user:nora"]);
    expect(reach(store, "@Desk, what is left?")).toEqual(["user:nora"]);
    expect(reach(store, "@on-call the boiler is out")).toEqual(["user:sam"]);
    // A record nobody is linked to is named, and tells nobody: a mention only tells.
    expect(reach(store, "@Bloom & Co sent the bill")).toEqual([]);
  });

  it("reaches whoever acts as a persona now, and its owner again once the claim runs out", () => {
    const store = open();
    store.apply({ name: ACT_AS, args: { id: "persona:desk", minutes: 30 } }, { author: norasAgent });
    expect(reach(store, "@Desk, what is left?")).toEqual(["agent agent:claude-nora for user:nora"]);
    const later = mentionablesOf(store.graph as never, store.schema, { now: "2026-12-16T11:00:00.000Z" });
    expect(reachedBy(mentionsIn("@Desk", later), later).map((one) => one.id)).toEqual(["user:nora"]);
  });

  it("tells the agent acting as a persona, as itself for its person, and the owner once it lets go", () => {
    const store = open();
    const told: SubscriptionMatch[] = [];
    const stop = watchSubscriptions(store, { subscriptions: memorySubscriptions(), app: "household", onSubscriptionMatch: (match) => void told.push(match) });
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "post-message", args: { room: "household", body: "@Desk can you order the soap?" } }, { author: sam });
    store.apply({ name: STOP_ACTING_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "post-message", args: { room: "household", body: "@Desk never mind" } }, { author: sam });
    stop();
    expect(told.map((match) => `${match.subscription.who.kind} ${match.subscription.who.id} for ${(match.subscription.who as Principal).onBehalfOf?.id ?? "nobody"}: ${match.byName}`)).toEqual(["agent agent:claude-nora for user:nora: Sam", "human user:nora for nobody: Sam"]);
  });

  it("asks a resolver a developer registered first, and the framework's own after it", () => {
    const store = open();
    // A vendor reaches whoever keeps the app's suppliers: Nora, here.
    undo.push(registerMentionResolver({ name: "vendors-reach-the-keeper", reach: (record) => (record.kind === "vendor" ? [{ id: "user:nora", name: "Nora Quinn" }] : undefined) }, store.schema));
    expect(reach(store, "@Bloom & Co sent the bill")).toEqual(["user:nora"]);
    // One that adds to what the framework says asks the next.
    undo.push(registerMentionResolver({ name: "on-call-and-the-keeper", reach: (record, context) => (record.kind === "role" ? [...context.next(), { id: "user:nora" }] : undefined) }));
    expect(reach(store, "@on-call the boiler is out")).toEqual(["user:sam", "user:nora"]);
    expect(whomMentionReaches({ id: "user:sam", kind: "user", label: "Sam" }, store.graph as never, store.schema).map((one) => one.id)).toEqual(["user:sam"]);
  });

  it("finds a resolver registered on the app as it was declared, in the store its rooms were folded for", () => {
    const declared = app();
    undo.push(registerMentionResolver({ name: "vendors", reach: (record) => (record.kind === "vendor" ? [{ id: "user:sam" }] : undefined) }, declared));
    expect(reach(open(declared), "@Bloom & Co")).toEqual(["user:sam"]);
  });
});

describe("acting as a persona", () => {
  it("is its owner's or their agent's to claim, one holder at a time, and grants nothing", () => {
    const store = open();
    expect(() => store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: samsAgent })).toThrow(/Only an agent acting for Desk's owner may act as it/);
    // A persona is an agent's: its owner names it, and their agent acts as it.
    expect(() => store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: nora })).toThrow(/Only an agent acting for Desk's owner/);
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    const desk = store.graph.getNode("persona:desk") as Record<string, unknown>;
    expect([desk["heldBy"], desk["heldByName"], desk["heldFor"]]).toEqual(["agent:claude-nora", "Claude Code", "user:nora"]);
    // Another of Nora's agents is refused while the first holds it: one holder.
    expect(() => store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: { ...norasAgent, id: "agent:codex-nora", name: "Codex" } })).toThrow(/Claude Code is acting as Desk until/);
    expect(() => store.apply({ name: ACT_AS, args: { id: "persona:desk", minutes: 60 * 25 } }, { author: norasAgent })).toThrow(/claim it again to keep it/);
    // Its holder renews it, and lets it go.
    store.apply({ name: ACT_AS, args: { id: "persona:desk", minutes: 120 } }, { author: norasAgent });
    expect((store.graph.getNode("persona:desk") as Record<string, unknown>)["heldUntil"]).toMatch(/^2026-12-16T12:/);
    store.apply({ name: STOP_ACTING_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    expect((store.graph.getNode("persona:desk") as Record<string, unknown>)["heldBy"]).toBeUndefined();
  });

  it("lets an agent claim the persona of the person it is bound to, by their record", () => {
    // The account's seat is bound to Nora's record: the owner is the record, never the account.
    const store = open();
    const account: Principal = { kind: "human", id: "acct-nora", name: "Nora Quinn", roles: ["keeper"] };
    bindPerson(store, account, "user:nora", { author: hostSeat() });
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: { kind: "agent", id: "agent:claude-acct-nora", name: "Claude Code", roles: ["keeper"], onBehalfOf: account } });
    expect((store.graph.getNode("persona:desk") as Record<string, unknown>)["heldFor"]).toBe("user:nora");
  });

  it("reads a first name alone as a person's, so a marked record sharing it shadows no one", () => {
    const offered = [{ id: "user:nora", name: "Nora Quinn", group: "people" }, { id: "vendor:nora", name: "Nora Bakes", group: "vendors" }];
    expect(mentionsIn("thanks @Nora", offered)).toEqual(["user:nora"]);
    expect(mentionsIn("ask @Nora Bakes", offered)).toEqual(["vendor:nora"]);
  });

  it("says a post as the persona, and whose agent said it; a seat not acting as it is refused", () => {
    const store = open();
    expect(() => store.apply({ name: "post-message", args: { room: "household", body: "Soap is ordered.", as: "persona:desk" } }, { author: norasAgent })).toThrow(/Act as Desk first/);
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "post-message", args: { room: "household", body: "Soap is ordered.", as: "persona:desk" } }, { author: norasAgent });
    expect(() => store.apply({ name: "post-message", args: { room: "household", body: "Me too.", as: "persona:desk" } }, { author: nora })).toThrow(/Act as Desk first/);
    const [said] = messagesIn(store.graph as never, "household");
    expect([said!.author, said!.authorKind, said!.authorName, said!.forName, said!.persona, said!.personaName]).toEqual(["agent:claude-nora", "agent", "Claude Code", "Nora Quinn", "persona:desk", "Desk"]);
  });

  it("is the framework's: the declaration gives back no act-as and keeps the marks", () => {
    const { document } = toDocument(app() as never);
    expect(Object.keys(document.acts ?? {})).not.toContain(ACT_AS);
    expect(document.kinds["persona"]).toMatchObject({ persona: true });
    expect(document.kinds["role"]).toMatchObject({ mentionable: true });
  });
});

describe("graview check", () => {
  const document = (kinds: Record<string, unknown>) => ({
    format: "graview-document",
    formatVersion: 1,
    name: "Household",
    kinds: { member: { people: true, label: "{name}", fields: { name: { type: "string", required: true } } }, ...kinds },
  });

  it("accepts a marked kind and a persona with its owner and claim", () => {
    const compiled = compileDocument(document({
      team: { mentionable: true, label: "{name}", fields: { name: { type: "string", required: true } }, edges: { member: { to: ["member"] } } },
      persona: { persona: true, label: "{name}", fields: { name: { type: "string", required: true }, heldBy: { type: "string" }, heldByName: { type: "string" }, heldFor: { type: "string" }, heldUntil: { type: "string" } }, edges: { owner: { to: ["member"] } } },
    }) as never);
    expect(compiled.findings.filter((one) => /^(mention|persona)-/.test(one.code))).toEqual([]);
    expect(compiled.ok).toBe(true);
    expect(checkApp(app() as never).findings.filter((one) => /^(mention|persona)-/.test(one.code))).toEqual([]);
  });

  it("refuses a mentionable kind with no label, and a persona with no owner or claim", () => {
    const compiled = compileDocument(document({
      vendor: { mentionable: true, fields: { code: { type: "string", required: true } } },
      persona: { persona: true, label: "{name}", fields: { name: { type: "string", required: true } } },
    }) as never);
    expect(compiled.findings.filter((one) => /^(mention|persona)-/.test(one.code)).map((one) => `${one.severity} ${one.code}`)).toEqual(["error mention-kind-unlabeled", "error persona-without-owner", "error persona-claim-fields"]);
    const unlabeled = defineNode("vendor", { fields: z.object({ name: z.string() }), mentionable: true });
    const checked = checkApp(defineApp({ name: "household", schema: createSchema([unlabeled, ...installation.kinds]), mutations: [...installation.mutations] as never }) as never);
    expect(checked.findings.filter((one) => one.code === "mention-kind-unlabeled").map((one) => `${one.severity} ${one.where}`)).toEqual(['error defineNode("vendor").label']);
  });
});
