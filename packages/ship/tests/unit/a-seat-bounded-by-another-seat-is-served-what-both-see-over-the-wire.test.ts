import { createSchema, defineApp, defineNode, servedLeftOut, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, liveProtocol, openRemote, seatHeaders, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/**
 * A SEAT BOUNDED BY ANOTHER SEAT'S SIGHT, OVER THE WIRE (Graview HQ
 * feature:f-seat-bounded-by-another-seat). The host decides who a request
 * is (`seatOf`) and hands Mia's seat bounded by Olive's, as an owner
 * viewing the app as a member. The state, a poll, the export and the
 * socket serve what both see — never Mia's own secret, nor her phone
 * number the owner's sight hides — and say that something was left out,
 * yes or no, as the app moves; the page reads it as `servedLeftOut`.
 */
const person = defineNode("person", { fields: z.object({ name: z.string(), phone: z.string().optional() }), people: true, plural: "People" });
const secret = defineNode("secret", { fields: z.object({ title: z.string() }), edges: { heldBy: { to: ["person"], cardinality: "many" } }, label: (node) => node.title, plural: "Secrets" });
const schema = createSchema([person, secret]);
const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["member"], kinds: ["person"] },
    { roles: ["owner"], kinds: ["person"], hide: ["phone"] },
    { roles: ["member", "owner"], kinds: ["secret"], via: "heldBy", owner: "bound" },
    { roles: ["owner"], kinds: ["secret"] },
  ],
};
const app = defineApp({ name: "club", schema, mutations: [], policy, version: 1 });
const olive: Principal = { kind: "human", id: "person:olive", name: "Olive", roles: ["owner"] };
const mia: Principal = { kind: "human", id: "person:mia", name: "Mia", roles: ["member"] };
const miaAsOlive: Principal = { ...mia, boundBy: olive };
const host: Principal = { kind: "system", id: "host" };
const HIDDEN = ["Mia's own secret", "555 0101"];

const club = (sights: Policy = policy) =>
  new Store<AnySchema>({
    schema: schema as unknown as AnySchema,
    policy: sights,
    snapshot: {
      nodes: [
        { id: "person:olive", kind: "person", name: "Olive" },
        { id: "person:mia", kind: "person", name: "Mia", phone: "555 0101" },
        { id: "secret:mine", kind: "secret", title: "Mia's own secret" },
        { id: "secret:shared", kind: "secret", title: "A secret they share" },
      ] as never,
      edges: [
        { kind: "heldBy", from: "secret:mine", to: "person:mia" },
        { kind: "heldBy", from: "secret:shared", to: "person:mia" },
        { kind: "heldBy", from: "secret:shared", to: "person:olive" },
      ],
    },
  });
const at = (path: string) => new Request(`https://club.example${path}`);
/** Mia's phone taken off, and her secret held by Olive too: nothing of Mia's is kept from Olive then. */
const nothingKept = (store: Store<AnySchema>) => {
  store.applyPrimitives([{ op: "patch-node", id: "person:mia", before: { phone: "555 0101" }, after: { phone: undefined } } as never], { author: host });
  return store.applyPrimitives([{ op: "add-edge", edge: { kind: "heldBy", from: "secret:mine", to: "person:olive" } }], { author: host });
};

describe("a seat bounded by another seat's sight, over the wire", () => {
  it("serves the state, a poll and the export as both see them, and says something was left out", async () => {
    const handler = await createStoreHandler({ app, store: club(), seatOf: () => miaAsOlive });
    const state = (await (await handler.handle(at("/graview/state"))).json()) as { leftOut?: true };
    expect(state.leftOut).toBe(true);
    for (const path of ["/graview/state", "/graview/since?seq=-1", "/graview/export"]) {
      const said = JSON.stringify(await (await handler.handle(at(path))).json());
      if (!path.includes("since")) expect(said, path).toContain("A secret they share");
      for (const hidden of HIDDEN) expect(said, path).not.toContain(hidden);
    }
    // Mia's own seat is served her secret and her phone, and nothing is said left out.
    const own = await createStoreHandler({ app, store: club(), seatOf: () => mia });
    const hers = (await (await own.handle(at("/graview/state"))).json()) as { leftOut?: true };
    expect(JSON.stringify(hers)).toContain("Mia's own secret");
    expect(hers.leftOut).toBeUndefined();
  });

  it("tells an open socket what both see as the app moves, and the signal with it", async () => {
    const store = club();
    const live = liveProtocol({ store });
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(miaAsOlive, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }));
    const welcome = heard.find((message) => message.t === "welcome") as Extract<LiveServerMessage, { t: "welcome" }>;
    expect(welcome.leftOut).toBe(true);
    for (const hidden of HIDDEN) expect(JSON.stringify(welcome)).not.toContain(hidden);
    // A change to Mia's own secret alone, after the socket opened: withheld, and still something left out.
    const renamed = store.applyPrimitives([{ op: "patch-node", id: "secret:mine", before: { title: "Mia's own secret" }, after: { title: "Mia's own secret, renamed" } } as never], { author: host });
    live.publish(renamed.ops, [peer]);
    const first = heard.filter((message) => message.t === "ops").at(-1) as Extract<LiveServerMessage, { t: "ops" }>;
    expect(first.leftOut).toBe(true);
    expect(JSON.stringify(first)).not.toContain("Mia's own secret");
    // Olive comes to hold it, and Mia's phone is taken off: nothing is left out now.
    live.publish(nothingKept(store).ops, [peer]);
    const later = heard.filter((message) => message.t === "ops").at(-1) as Extract<LiveServerMessage, { t: "ops" }>;
    expect(later.leftOut).toBeUndefined();
  });

  it("marks the page's own store as its host said, and moves the mark as the host does", async () => {
    const store = club();
    const handler = await createStoreHandler({ app, store, seatOf: () => miaAsOlive });
    const fetcher = (async (url: string, init?: RequestInit) => handler.handle(new Request(url, init))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://club.example", principal: miaAsOlive, fetch: fetcher, pollMs: 0 });
    expect(servedLeftOut(remote.store)).toBe(true);
    expect(remote.store.graph.getNode("secret:mine")).toBeUndefined();
    expect(remote.store.graph.getNode("person:mia")).not.toHaveProperty("phone");
    nothingKept(store);
    await remote.pull();
    expect(servedLeftOut(remote.store)).toBe(false);
    expect(remote.store.graph.getNode("secret:mine")).toBeDefined();
    remote.close();
  });

  it("judges on the page as the host served it, where the page holds neither seat's own record to read their links by", async () => {
    // A member sees only their own person: the owner's record, and the owner's link to the secret they share, never reach the page.
    const ownPeople: Policy = { ...policy, sees: [{ roles: ["member"], kinds: ["person"], own: true }, ...policy.sees!.slice(1)] };
    const store = club(ownPeople);
    const served = defineApp({ name: "club", schema, mutations: [], policy: ownPeople, version: 1 });
    const handler = await createStoreHandler({ app: served, store, seatOf: () => miaAsOlive });
    const fetcher = (async (url: string, init?: RequestInit) => handler.handle(new Request(url, init))) as typeof fetch;
    const remote = await openRemote({ app: served, url: "https://club.example", principal: miaAsOlive, fetch: fetcher, pollMs: 0 });
    const hosts = store.seenBy(miaAsOlive).graph.allNodes().map((node) => node.id).sort();
    expect(hosts).toEqual(["person:mia", "secret:shared"]);
    expect(remote.store.graph.allNodes().map((node) => node.id).sort()).toEqual(hosts);
    expect(remote.store.seenBy(miaAsOlive).graph.allNodes().map((node) => node.id).sort()).toEqual(hosts);
    expect(remote.store.seenBy(miaAsOlive).graph.getNode("person:mia")).not.toHaveProperty("phone");
    remote.close();
  });

  it("is said to nobody as somebody here: the member is not shown present while the owner looks as them", async () => {
    const seats: Record<string, Principal> = { bounded: miaAsOlive, olive };
    const handler = await createStoreHandler({ app, store: club(), seatOf: (request) => seats[request.headers.get("authorization") ?? ""] ?? olive });
    const heard: LiveServerMessage[] = [];
    const open = async (who: string, send: (text: string) => void) => {
      const connection = await handler.connect(new Request(`https://club.example${LIVE_PATH}`, { headers: { authorization: who } }), { send });
      if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
      connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
      connection.receive(JSON.stringify({ t: "here", presence: { participant: `human:${who}:tab`, hue: 1, stop: "/", at: "" } }));
      for (let tries = 0; tries < 50; tries++) await new Promise((settle) => setTimeout(settle, 1));
    };
    await open("olive", (text) => heard.push(JSON.parse(text) as LiveServerMessage));
    await open("bounded", () => {});
    const who = (heard.filter((message) => message.t === "presence").at(-1) as Extract<LiveServerMessage, { t: "presence" }> | undefined)?.who ?? [];
    expect(who.some((one) => one.name === "Mia")).toBe(false);
    expect(JSON.stringify(await (await handler.handle(new Request("https://club.example/graview/here", { method: "POST", headers: { authorization: "bounded", "content-type": "application/json" }, body: JSON.stringify({ presence: { participant: "human:bounded:tab2", hue: 1, stop: "/", at: "" } }) }))).json())).not.toContain("Mia");
    const after = (await (await handler.handle(new Request("https://club.example/graview/who", { headers: { authorization: "olive" } }))).json()) as { who: { name?: string }[] };
    expect(after.who.some((one) => one.name === "Mia")).toBe(false);
  });

  it("changes and reads nothing of the member's through the host's other doors: subscriptions, tellings, what could not be done, views and leaving", async () => {
    const seats: Record<string, Principal> = { bounded: miaAsOlive, mia };
    const handler = await createStoreHandler({ app, store: club(), seatOf: (request) => seats[request.headers.get("authorization") ?? ""] ?? mia });
    const ask = async (who: string, path: string, method = "GET", body?: unknown) => {
      const response = await handler.handle(new Request(`https://club.example${path}`, { method, headers: { authorization: who, "content-type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }));
      return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as Record<string, unknown>) };
    };
    // Mia's own, kept before Olive looks as her.
    expect((await ask("mia", "/graview/subscriptions", "POST", { add: { when: { on: "created", kind: "secret" } } })).status).toBe(201);
    expect((await ask("mia", "/graview/told", "POST", { telling: { words: "show my secret", target: { on: "record", kind: "secret", id: "secret:mine" }, decided: { type: "answer" }, outcome: "answered", id: "tl-1" } })).status).toBe(201);
    expect(await ask("bounded", "/graview/subscriptions")).toEqual({ status: 200, body: { subscriptions: [] } });
    expect((await ask("bounded", "/graview/subscriptions", "POST", { add: { when: { on: "created", kind: "secret" } } })).status).toBe(403);
    const told = await ask("bounded", "/graview/told");
    expect(told.status).toBe(403);
    expect(JSON.stringify(told.body)).not.toContain("show my secret");
    expect((await ask("bounded", "/graview/told", "POST", { telling: { words: "as Mia", target: { on: "app" }, decided: { type: "answer" }, outcome: "answered", id: "tl-2" } })).body).toEqual({ kept: false });
    expect((await ask("bounded", "/graview/told/tl-1", "DELETE")).status).toBe(403);
    expect((await ask("bounded", "/graview/friction", "POST", { event: { type: "search-miss", words: "as Mia" } })).body).toEqual({ kept: false });
    expect((await ask("bounded", "/graview/views", "POST", { hide: "secrets" })).status).not.toBe(200);
    // Mia's own are as she left them.
    expect(((await ask("mia", "/graview/subscriptions")).body?.subscriptions as unknown[]).length).toBe(1);
    expect(JSON.stringify((await ask("mia", "/graview/told")).body)).toContain("show my secret");
  });

  it("carries the bound in the seat's headers to a host that trusts them, so a page is served what both see there too", async () => {
    expect(seatHeaders(miaAsOlive)["x-graview-within"]).toBeDefined();
    const store = club();
    const handler = await createStoreHandler({ app, store, trustSeatHeaders: true });
    const fetcher = (async (url: string, init?: RequestInit) => handler.handle(new Request(url, init))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://club.example", principal: miaAsOlive, fetch: fetcher, pollMs: 0 });
    expect(remote.store.graph.getNode("secret:mine")).toBeUndefined();
    expect(servedLeftOut(remote.store)).toBe(true);
    const state = JSON.stringify(await (await handler.handle(new Request("https://club.example/graview/state", { headers: seatHeaders(miaAsOlive) }))).json());
    for (const hidden of HIDDEN) expect(state).not.toContain(hidden);
    remote.close();
  });

  it("carries the bound of the person an agent acts for, and every part of a bound its sight reads, to a host that trusts seat headers", async () => {
    const handler = await createStoreHandler({ app, store: club(), trustSeatHeaders: true });
    const asked = async (who: Principal) => JSON.stringify(await (await handler.handle(new Request("https://club.example/graview/state", { headers: seatHeaders(who) }))).json());
    const helper: Principal = { kind: "agent", id: "agent:helper", roles: ["member"], onBehalfOf: miaAsOlive };
    expect(seatHeaders(helper)["x-graview-for-within"]).toBeDefined();
    for (const hidden of HIDDEN) expect(await asked(helper)).not.toContain(hidden);
    const refused = await handler.handle(new Request("https://club.example/graview/ops", { method: "POST", headers: { ...seatHeaders(helper), "content-type": "application/json" }, body: JSON.stringify({ calls: [] }) }));
    expect(refused.status).not.toBe(500);
    // A bound that is a link visitor is read back as one, never as a plain account.
    const linkBound: Principal = { ...mia, boundBy: { kind: "human", id: "olive", roles: ["owner"], linkVisitor: true, visitorKey: "k1" } };
    const said = decodeURIComponent(seatHeaders(linkBound)["x-graview-within"]!);
    expect(JSON.parse(said)).toMatchObject({ linkVisitor: true, visitorKey: "k1" });
    // A bound header that cannot be read narrows the seat to nobody's, never to the member's own.
    const garbled = JSON.stringify(await (await handler.handle(new Request("https://club.example/graview/state", { headers: { ...seatHeaders(mia), "x-graview-within": "%7Bnot-json" } }))).json());
    for (const hidden of HIDDEN) expect(garbled).not.toContain(hidden);
    expect(garbled).not.toContain("secret:mine");
  });
});
