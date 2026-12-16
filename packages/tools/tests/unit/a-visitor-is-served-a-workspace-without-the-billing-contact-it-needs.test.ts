import { createMemoryAdapter, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import type { GraviewDocument } from "@graview/core/document";
import { compileDocument } from "@graview/core/check";
import { createStoreHandler, liveProtocol, openRemote, seatHeaders, type LivePeer, type LiveServerMessage } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { createToolRuntime, deriveAffordances } from "../../src/index.js";

/**
 * A VISITOR IS SERVED A WORKSPACE WITHOUT THE BILLING CONTACT IT NEEDS
 * (Graview HQ feature:f-sights-say-a-control-plane). Every workspace needs
 * a billing contact; a public directory shows visitors its name and slug
 * alone. On every surface a seat is served through — the routes, the
 * socket, a page `openRemote` opened and what it is pushed after, the
 * actions the page offers, an agent's tools — the visitor is served the
 * workspace without the contact, never the contact, and offered no act
 * that cannot run without one.
 */
const directory: GraviewDocument = {
  format: "graview-document",
  formatVersion: 2,
  name: "Directory",
  kinds: {
    workspace: {
      noun: "workspace",
      plural: "workspaces",
      label: "{name}",
      fields: { name: { type: "string", required: true }, slug: { type: "string", required: true }, billing: { type: "string", required: true }, note: { type: "string" } },
    },
  },
  acts: {
    "add-workspace": { title: "Add a workspace", creates: "workspace" },
    "set-billing": { title: "Set the billing contact", on: "workspace", writes: ["billing"] },
    "write-note": { title: "Write a note", on: "workspace", writes: ["note"] },
  },
  roles: ["member", "visitor"],
  policy: {
    grants: [{ roles: ["member"], mutations: "*" }, { roles: ["visitor"], mutations: ["write-note"] }],
    sees: [{ roles: ["member"], kinds: ["workspace"] }, { roles: ["visitor"], kinds: ["workspace"], fields: ["name", "slug", "note"] }],
  },
} as unknown as GraviewDocument;

/**
 * The same directory with the visitor also granted acts that cannot run
 * without the billing contact. The check refuses such a document
 * (`sight-hides-a-required-field-an-act-needs`), so the grant is put on the
 * compiled app, as a host that skipped the check would serve it: nothing
 * offers those acts all the same.
 */
const granting =
  (acts: readonly string[]) =>
  (app: GraviewApp<AnySchema>): GraviewApp<AnySchema> => ({ ...app, policy: { ...app.policy!, grants: [...app.policy!.grants, { roles: ["visitor"], mutations: [...acts] }] } });

const mia: Principal = { kind: "human", id: "acct_mia", name: "Mia", roles: ["member"] };
const vic: Principal = { kind: "human", id: "acct_vic", name: "Vic", roles: ["visitor"] };
const BILLING = /acme\.test|beta\.test/;

function compiled(document: GraviewDocument): GraviewApp<AnySchema> {
  const made = compileDocument(document);
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

async function served(widen: (app: GraviewApp<AnySchema>) => GraviewApp<AnySchema> = (app) => app) {
  const app = widen(compiled(directory));
  const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), trustSeatHeaders: true });
  const acme = handler.store.apply({ name: "add-workspace", args: { name: "Acme", slug: "acme", billing: "bill@acme.test" } }, { author: mia }).minted?.[0] as string;
  const fetcher = (seat: Principal) => ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(seat) } }))) as typeof fetch;
  const page = async (seat: Principal) => {
    const remote = await openRemote({ app: app as never, url: "https://store.example", principal: seat, live: false, pollMs: 0, fetch: fetcher(seat) } as never);
    const store = (remote as unknown as { store: Store<AnySchema> }).store;
    const said = remote as unknown as { pull(): Promise<unknown>; settled(): Promise<unknown>; close?(): void };
    return { store, pull: () => said.pull(), settled: () => said.settled(), close: () => said.close?.() };
  };
  return { app, handler, acme, fetcher, page };
}

describe("a visitor and a workspace whose billing contact the visitor may not see", () => {
  it("is served the workspace on the routes without the billing contact", async () => {
    const { handler, acme, fetcher } = await served();
    const state = (await (await fetcher(vic)("https://store.example/graview/state")).json()) as { snapshot: { nodes: Record<string, unknown>[] }; log: unknown[] };
    const workspace = state.snapshot.nodes.find((node) => node["id"] === acme);
    expect(workspace).toMatchObject({ name: "Acme", slug: "acme" });
    expect(workspace).not.toHaveProperty("billing");
    expect(JSON.stringify(state)).not.toMatch(BILLING);
    await handler.close();
  });

  it("is pushed over the socket a workspace made after, without its billing contact", async () => {
    const { handler } = await served();
    const live = liveProtocol({ store: handler.store });
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(vic, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: "s0" }));
    const landed = handler.store.apply({ name: "add-workspace", args: { name: "Beta", slug: "beta", billing: "pay@beta.test" } }, { author: mia });
    live.publish(landed.ops, [peer]);
    const said = JSON.stringify(heard);
    expect(said).toContain('"name":"Beta"');
    expect(said).not.toMatch(BILLING);
    await handler.close();
  });

  it("holds it on the page without the contact, takes the one made after, and says no problem of either", async () => {
    const { handler, acme, page } = await served();
    const held = await page(vic);
    expect(held.store.graph.getNode(acme)).toMatchObject({ name: "Acme" });
    expect(held.store.graph.getNode(acme)).not.toHaveProperty("billing");
    const beta = handler.store.apply({ name: "add-workspace", args: { name: "Beta", slug: "beta", billing: "pay@beta.test" } }, { author: mia }).minted?.[0] as string;
    await held.pull();
    expect(held.store.graph.getNode(beta)).toMatchObject({ name: "Beta", slug: "beta" });
    expect(JSON.stringify(held.store.graph.snapshot())).not.toMatch(BILLING);
    expect(held.store.findings()).toEqual([]);
    held.close();
    await handler.close();
  });

  it("sends the host what the visitor's page writes, and the host keeps the billing contact the page never held", async () => {
    const { handler, acme, page } = await served(granting(["set-billing"]));
    const held = await page(vic);
    held.store.apply({ name: "write-note", args: { id: acme, note: "Open on Fridays" } }, { author: vic });
    await held.settled();
    expect(handler.store.graph.getNode(acme)).toMatchObject({ note: "Open on Fridays", billing: "bill@acme.test" });
    // A write of the contact is refused on the page, empty or not, as the host refuses it.
    for (const billing of ["", "x@else.test"]) {
      expect(() => held.store.apply({ name: "set-billing", args: { id: acme, billing } }, { author: vic })).toThrow(/does not take "billing"/);
      expect(() => handler.store.apply({ name: "set-billing", args: { id: acme, billing } }, { author: vic })).toThrow(/does not take "billing"/);
    }
    expect(handler.store.graph.getNode(acme)).toMatchObject({ billing: "bill@acme.test" });
    held.close();
    await handler.close();
  });

  it("offers the visitor no act that cannot run without the billing contact, on the page or as an agent's tool", async () => {
    const { handler, acme, page } = await served(granting(["add-workspace", "set-billing"]));
    const held = await page(vic);
    const offered = deriveAffordances(held.store, [acme], { principal: vic }).affordances.map((affordance) => affordance.mutation);
    expect(offered).toContain("write-note");
    expect(offered).not.toContain("set-billing");
    const kindOffered = deriveAffordances(held.store, [], { principal: vic, kindSelection: ["workspace"] } as never).affordances.map((affordance) => affordance.mutation);
    expect(kindOffered).not.toContain("add-workspace");
    // The member is offered both.
    const memberPage = await page(mia);
    expect(deriveAffordances(memberPage.store, [acme], { principal: mia }).affordances.map((affordance) => affordance.mutation)).toContain("set-billing");

    const tools = createToolRuntime(handler.store, { author: vic }).definitions.map((tool) => tool.act ?? tool.name);
    expect(tools).toContain("write-note");
    expect(tools).not.toContain("set-billing");
    expect(tools).not.toContain("add-workspace");
    expect(createToolRuntime(handler.store, { author: mia }).definitions.map((tool) => tool.act ?? tool.name)).toEqual(expect.arrayContaining(["set-billing", "add-workspace"]));
    held.close();
    memberPage.close();
    await handler.close();
  });

  it("tells an agent for the visitor the workspace and never its billing contact", async () => {
    const { handler, acme } = await served();
    const runtime = createToolRuntime(handler.store, { author: vic });
    const node = JSON.stringify(await runtime.call("get_node", { id: acme }));
    expect(node).toContain("Acme");
    expect(node).not.toMatch(BILLING);
    expect(JSON.stringify(await runtime.call("get_graph", {}))).not.toMatch(BILLING);
    expect(JSON.stringify(await runtime.call("find", { query: "acme.test" }))).not.toMatch(BILLING);
    await handler.close();
  });
});
