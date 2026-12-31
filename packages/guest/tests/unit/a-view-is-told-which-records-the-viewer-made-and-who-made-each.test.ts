import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, nodeRef, seatMark, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { createGuestHost } from "../../src/host/frame.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import type { GuestNode, GuestProps } from "../../src/protocol.js";
import { inbox } from "./showroom.js";

/*
 * A VIEW IS TOLD WHICH RECORDS THE VIEWER MADE, AND WHO MADE EACH WHERE THE
 * SEAT MAY SEE MAKERS (Graview HQ feature:f-views-know-who-made-a-record).
 * A public tickets page: anybody signed in sends a ticket and sees only
 * their own (the `own` sight, which reads who made it); staff see every
 * ticket and who sent it, and split Mine from Everyone's. The app keeps no
 * people kind: a ticket's sender is only the author of the change that
 * made it. Each record a view is handed says `$mine: true` where the viewer
 * made it, and `$by: { name }` where the seat is told its maker as Activity
 * tells it — and a seat that sees only its own learns nothing of anyone
 * else.
 */

const ticket = defineNode("ticket", {
  fields: z.object({ title: z.string() }),
  plural: "Tickets",
  edges: { about: { to: ["contact"], cardinality: "one", description: "who it is about", inverse: "their tickets" } },
});
const contact = defineNode("contact", { fields: z.object({ label: z.string() }), plural: "Contacts" });
const schema = createSchema([ticket, contact]);
const { defineMutation } = bindSchema(schema);
const send = defineMutation("send-ticket", {
  title: "Send a ticket",
  creates: ["ticket"],
  input: z.object({ title: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "ticket"), kind: "ticket", title: args.title });
  },
});
const logCall = defineMutation("log-call", {
  title: "Log a call",
  creates: ["ticket"],
  input: z.object({ title: z.string(), contactId: nodeRef(["contact"]) }),
  apply(ctx, args) {
    const id = ctx.freshId(args.title, "ticket");
    ctx.addNode({ id, kind: "ticket", title: args.title });
    ctx.addEdge({ kind: "about", from: id, to: args.contactId });
  },
});
const policy: Policy = {
  grants: [
    { roles: ["staff"], mutations: "*" },
    { roles: ["member", "reception"], mutations: ["send-ticket"] },
  ],
  sees: [
    { roles: ["staff"], kinds: ["ticket", "contact"] },
    { roles: ["reception"], kinds: ["ticket"] },
    { roles: ["member"], kinds: ["ticket", "contact"], own: true },
  ],
};

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam Reyes", roles: ["staff"] };
const rita: Principal = { kind: "human", id: "user:rita", name: "Rita Moss", roles: ["reception"] };
const ana: Principal = { kind: "human", id: "user:ana", name: "Ana Lind", roles: ["member"] };
const ben: Principal = { kind: "human", id: "user:ben", name: "Ben Ortiz", roles: ["member"] };
const cara: Principal = { kind: "human", id: "user:cara", name: "Cara Voss", roles: ["member"] };

/** Ana sends one ticket, two other members send two, and Sam sends one of his own; `others` says who sent the two. */
function desk(others: readonly [Principal, Principal] = [ben, cara]) {
  const store = new Store<AnySchema>({ schema, mutations: [send, logCall], policy, seatMarks: (me) => seatMark(me, "the app's own"), snapshot: { nodes: [{ id: "contact:dora", kind: "contact", label: "Dora Pike" }, { id: "user:ana", kind: "contact", label: "Ana Lind" }] as never, edges: [] } });
  store.apply({ name: "send-ticket", args: { title: "The form will not load" } }, { author: ana });
  store.apply({ name: "send-ticket", args: { title: "Refund for March" } }, { author: others[0] });
  store.apply({ name: "send-ticket", args: { title: "Wrong address" } }, { author: others[1] });
  store.apply({ name: "send-ticket", args: { title: "Check the printer" } }, { author: sam });
  return store;
}

const manifest: WorkerViewManifest = { name: "tickets", attach: "ticket", cardinality: "many" };
const handed = (store: Store<AnySchema>, principal: Principal): GuestProps => workerViewProps(store as never, principal, { manifest });
const pushed = (store: Store<AnySchema>, principal: Principal): GuestProps => {
  const { said, send: post } = inbox();
  createGuestHost({ store: store as never, principal, view: "tickets", nonce: "n", send: post, input: () => ({ nodes: store.graph.nodesOfKind("ticket" as never).map((one: { readonly id: string }) => ({ id: one.id })) }) }).push();
  return (said[0] as { props: GuestProps }).props;
};
const byTitle = (props: GuestProps): Record<string, GuestNode> => Object.fromEntries((props.nodes ?? []).map((node) => [node["title"] as string, node]));
const sentBy = (node: GuestNode | undefined) => (node?.["$by"] as { readonly name: string } | undefined)?.name;

describe.each([
  ["a worker view", handed],
  ["a frame view", pushed],
])("%s", (_, viewOf) => {
  it("can say who sent each ticket to a seat that may see makers", () => {
    const tickets = byTitle(viewOf(desk(), sam));
    expect(Object.keys(tickets).sort()).toEqual(["Check the printer", "Refund for March", "The form will not load", "Wrong address"]);
    expect(sentBy(tickets["The form will not load"])).toBe("Ana Lind");
    expect(sentBy(tickets["Refund for March"])).toBe("Ben Ortiz");
    expect(sentBy(tickets["Wrong address"])).toBe("Cara Voss");
    expect(tickets["Refund for March"]?.["$by"]).toEqual({ name: "Ben Ortiz" });
  });

  it("splits Mine from Everyone's for that seat", () => {
    const tickets = Object.values(byTitle(viewOf(desk(), sam)));
    expect(tickets.filter((node) => node["$mine"] === true).map((node) => node["title"])).toEqual(["Check the printer"]);
    for (const node of tickets) if (node["title"] !== "Check the printer") expect(node).not.toHaveProperty("$mine");
  });

  it("tells a seat that sees only its own each of them is its own, and learns nothing about anyone else", () => {
    const props = viewOf(desk(), ana);
    expect((props.nodes ?? []).map((node) => [node["title"], node["$mine"]])).toEqual([["The form will not load", true]]);
    const said = JSON.stringify(props);
    expect(said).not.toContain(ana.id!);
    for (const other of [ben, cara, sam]) {
      expect(said).not.toContain(other.name!);
      expect(said).not.toContain(other.id!);
    }
  });

  it("hands a seat that sees only its own nothing that tells two other senders apart", () => {
    // The two other tickets sent by one member, or by two: what Ana is handed is the same.
    expect(JSON.stringify(viewOf(desk([ben, ben]), ana))).toBe(JSON.stringify(viewOf(desk([ben, cara]), ana)));
  });

  it("tells a seat that sees only its own no other maker of a record joined to its own, though its Activity names them", () => {
    const store = desk();
    store.apply({ name: "log-call", args: { title: "Called Ana back", contactId: "user:ana" } }, { author: sam });
    const props = viewOf(store, ana);
    const called = byTitle(props)["Called Ana back"];
    // The ticket is Ana's to see, joined to her own record, and the change that made it is hers to read whole.
    expect(called).toBeDefined();
    expect(store.seenBy(ana).log.all().at(-1)?.author).toMatchObject({ id: sam.id });
    expect(called).not.toHaveProperty("$by");
    expect(called).not.toHaveProperty("$mine");
    expect(JSON.stringify(props)).not.toContain(sam.name!);
  });

  it("names the person an agent sent a ticket for", () => {
    const store = desk();
    store.apply({ name: "send-ticket", args: { title: "Sent by an agent" } }, { author: { kind: "agent", id: "agent:helper", name: "Helper", onBehalfOf: ben } });
    expect(sentBy(byTitle(viewOf(store, sam))["Sent by an agent"])).toBe("Ben Ortiz");
  });

  it("tells a seat every signed-out visitor shares that nothing is its own", () => {
    const store = desk();
    const visitor: Principal = { kind: "human", id: "anonymous", roles: ["staff"], shared: true };
    store.apply({ name: "send-ticket", args: { title: "Sent signed out" } }, { author: visitor });
    expect(byTitle(viewOf(store, visitor))["Sent signed out"]).not.toHaveProperty("$mine");
  });

  it("hands no sender for a ticket whose making the seat is not told, as Activity tells it", () => {
    const store = desk();
    store.apply({ name: "log-call", args: { title: "Called about the bill", contactId: "contact:dora" } }, { author: sam });
    const tickets = byTitle(viewOf(store, rita));
    expect(tickets["Called about the bill"]).toBeDefined();
    expect(tickets["Called about the bill"]).not.toHaveProperty("$by");
    expect(sentBy(tickets["Wrong address"])).toBe("Cara Voss");
  });

  it("never hands a sender by an email address or an id", () => {
    const store = desk();
    store.apply({ name: "send-ticket", args: { title: "No name given" } }, { author: { kind: "human", id: "user:dan", roles: ["member"] } });
    store.apply({ name: "send-ticket", args: { title: "Named by id" } }, { author: { kind: "human", id: "user:fay", name: "user:fay", roles: ["member"] } });
    store.apply({ name: "send-ticket", args: { title: "Named by email" } }, { author: { kind: "human", id: "user:eve", name: "eve@example.com", roles: ["member"] } });
    const tickets = byTitle(viewOf(store, sam));
    expect(tickets["No name given"]).not.toHaveProperty("$by");
    expect(tickets["Named by email"]).not.toHaveProperty("$by");
    expect(tickets["Named by id"]).not.toHaveProperty("$by");
  });

  it("hands no sender for a ticket the app made itself", () => {
    const store = desk();
    store.apply({ name: "send-ticket", args: { title: "Made by a rule" } }, { author: { kind: "system", name: "Weekly sweep" } });
    expect(byTitle(viewOf(store, sam))["Made by a rule"]).not.toHaveProperty("$by");
  });
});
