import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import type { AnySchema, GraviewApp } from "@graview/core";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { createStoreHandler, exportBundle, linkedQuestionOf, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";
import { HOST_ADDRESS } from "@graview/core";
import { ada, FakeHost, manifest, record, SEATS, storeOf, yours } from "../support/host-kinds.js";
import type { HostManifest, HostRecord, KindHost } from "@graview/core/host";
import type { Principal } from "@graview/core";

/*
 * A RECORD KEPT HERE LINKS A RECORD THE HOST KEEPS (Graview HQ
 * feature:f-host-backed-kinds): a pin about an app. The link is a value on
 * the pin (`app:a1`), never a record of the host kept here: the store, its
 * log and its export hold only the id. It is made only where the host
 * answers the record for the seat linking it, read by id as that seat, and
 * refused in one sentence otherwise — whether the record is another seat's
 * or none at all. Taking one off, or taking the change back, asks nothing of
 * the host. Another seat who sees the pin is sent the id and nothing of the
 * record their own window does not hold.
 */

const linking = () => {
  const doc = JSON.parse(JSON.stringify(yours)) as typeof yours & { kinds: Record<string, Record<string, unknown>> };
  doc.kinds["pin"]!["edges"] = { app: { to: ["app"], cardinality: "one" } };
  return doc;
};

function compiled(): GraviewApp<AnySchema> {
  const doc = linking();
  const made = compileDocument(doc, { system: systemDeclaration({ manifest, hashes: [declarationHash(doc)], app: "app_yours" }), app: "app_yours" });
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://yours.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });
const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};

async function handlerWith(host: FakeHost) {
  const app = compiled();
  const store = storeOf(app);
  const handler = await createStoreHandler({ app, store, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? ada, kindHost: host, kindHostName: "Graview Cloud" });
  return { app, store, handler };
}

async function socket(handler: Awaited<ReturnType<typeof handlerWith>>["handler"], who: string) {
  const heard: LiveServerMessage[] = [];
  const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) });
  if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
  connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
  await settle();
  let cid = 0;
  const call = async (calls: unknown[], batch = `batch:t:${++cid}`) => {
    connection.receive(JSON.stringify({ t: "call", cid: `c${cid}`, batch, calls }));
    await settle();
    return heard.filter((message) => message.t === "ack" || message.t === "refused").at(-1) as Extract<LiveServerMessage, { t: "ack" | "refused" }>;
  };
  const undo = async (batches: string[]) => {
    connection.receive(JSON.stringify({ t: "undo", cid: `u${++cid}`, batches }));
    await settle();
    return heard.filter((message) => message.t === "ack" || message.t === "refused").at(-1) as Extract<LiveServerMessage, { t: "ack" | "refused" }>;
  };
  return { heard, call, undo };
}

const pinOf = (store: Awaited<ReturnType<typeof handlerWith>>["store"]) => store.graph.nodesOfKind("pin" as never)[0] as unknown as Record<string, unknown>;
const reads = (host: FakeHost) => host.asked.filter((one) => one.call === "read").length;

describe("a record kept here links a record the host keeps", () => {
  it("is linked where the host answers the record for the seat linking it, and keeps only its id", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger", secret: "Kept-secret" })]);
    const { app, store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "About the ledger" } }], { author: ada });
    const forAda = await socket(handler, "ada");
    const pin = pinOf(store)["id"] as string;
    const answer = await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:a1" } }]);
    expect(answer.t).toBe("ack");
    expect(pinOf(store)["app"]).toBe("app:a1");
    expect(host.asked.filter((one) => one.call === "read").map((one) => one.seat)).toEqual(["ada"]);
    // Nothing of the host's record is kept: not in the graph, the log, or what is exported.
    const kept = JSON.stringify({ snapshot: store.graph.snapshot(), log: store.log, bundle: exportBundle(app, store) });
    expect(kept).not.toContain("Ledger");
    expect(kept).not.toContain("Kept-secret");
    expect(store.graph.snapshot().nodes.some((node) => node.kind === "app")).toBe(false);
    expect(store.graph.snapshot().edges).toEqual([]);
  });

  it("is refused in one sentence for another seat's record and for none at all, and nothing is written", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    host.apps.set("bo", [record("b1", { name: "Bo's own" })]);
    const { store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const forAda = await socket(handler, "ada");
    const pin = pinOf(store)["id"] as string;
    const others = await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:b1" } }]);
    const none = await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:nothing" } }]);
    expect(others.t, JSON.stringify([others, none])).toBe("refused");
    expect(none.t).toBe("refused");
    const said = (message: typeof others) => (message as { sentence?: string }).sentence;
    expect(said(others)).toBe('"Change the pin" can\'t link that record: it is not a record you can see');
    expect(said(none)).toBe(said(others));
    expect(JSON.stringify(others)).not.toContain("Bo's own");
    expect(pinOf(store)["app"]).toBeUndefined();
  });

  it("is refused while the host cannot be reached, said as that", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const { store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const forAda = await socket(handler, "ada");
    host.slow = true;
    const answer = await forAda.call([{ name: "edit-pin", args: { id: pinOf(store)["id"], app: "app:a1" } }]);
    await new Promise((done) => setTimeout(done, 250));
    await settle();
    const refused = forAda.heard.filter((message) => message.t === "refused").at(-1) ?? answer;
    expect(refused.t).toBe("refused");
    expect(JSON.stringify(refused)).toContain("Couldn't reach Graview Cloud");
    expect(pinOf(store)["app"]).toBeUndefined();
  });

  it("is taken off, and taken back, without asking the host — after the record left the seat's window too", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const { store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const forAda = await socket(handler, "ada");
    const pin = pinOf(store)["id"] as string;
    expect((await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:a1" } }], "batch:t:100")).t).toBe("ack");
    // The host no longer answers it for her.
    host.apps.set("ada", []);
    const before = reads(host);
    // Her note changes beside it: the link it already held stays, asked of nobody.
    const noted = await forAda.call([{ name: "edit-pin", args: { id: pin, note: "Still about it" } }]);
    expect(noted, JSON.stringify(noted)).toMatchObject({ t: "ack" });
    expect(pinOf(store)["app"]).toBe("app:a1");
    // Taken off.
    expect((await forAda.call([{ name: "edit-pin", args: { id: pin, app: null } }], "batch:t:101")).t).toBe("ack");
    expect(pinOf(store)["app"]).toBeUndefined();
    // And that taken back: the id the pin held is put back, and the host is asked nothing.
    expect((await forAda.undo(["batch:t:101"])).t).toBe("ack");
    expect(pinOf(store)["app"]).toBe("app:a1");
    expect(reads(host)).toBe(before);
  });

  it("is sent to another seat who sees the pin as the id alone, with nothing of a record their own window lacks", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger", secret: "Kept-secret" })]);
    host.apps.set("bo", [record("b1", { name: "Bo's own" })]);
    const { store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const forAda = await socket(handler, "ada");
    const forBo = await socket(handler, "bo");
    expect((await forAda.call([{ name: "edit-pin", args: { id: pinOf(store)["id"], app: "app:a1" } }])).t).toBe("ack");
    await settle();
    const heard = JSON.stringify(forBo.heard);
    expect(heard).toContain("app:a1");
    expect(heard).not.toContain("Ledger");
    expect(heard).not.toContain("Kept-secret");
    // Bo was never read as Ada, nor Ada as Bo.
    expect(host.asked.every((one) => one.seat === "ada" || one.seat === "bo")).toBe(true);
  });

  it("is refused by a store no server holding the host stands in front of", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const { store } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const pin = pinOf(store)["id"] as string;
    expect(() => store.applyAll([{ name: "edit-pin", args: { id: pin, app: "app:a1" } }], { author: ada })).toThrow(/only the server that holds the host links one/);
    expect(pinOf(store)["app"]).toBeUndefined();
  });

  it("is judged the same through a POST as on the socket", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    host.apps.set("bo", [record("b1", { name: "Bo's own" })]);
    const { store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const pin = pinOf(store)["id"] as string;
    const post = (app: string) => handler.handle(at("/graview/ops", "ada", { method: "POST", body: JSON.stringify({ calls: [{ name: "edit-pin", args: { id: pin, app } }] }) }));
    expect((await post("app:b1")).status).toBe(409);
    expect(pinOf(store)["app"]).toBeUndefined();
    expect((await post("app:a1")).status).toBe(200);
    expect(pinOf(store)["app"]).toBe("app:a1");
  });

  it("is never answered by the door a page reads other apps' records through", () => {
    for (const question of [{ ref: { address: HOST_ADDRESS, kind: "app", id: "a1" } }, { search: { address: HOST_ADDRESS, kinds: ["app"], query: "" } }, { walk: { from: { address: HOST_ADDRESS, kind: "app", id: "a1" }, direction: "out", relation: "workspace" } }]) {
      expect(linkedQuestionOf(question)).toHaveProperty("refused");
    }
    expect(linkedQuestionOf({ ref: { address: "@nick/house", kind: "house", id: "h1" } })).toEqual({ ref: { address: "@nick/house", kind: "house", id: "h1" } });
  });

  it("asks again of a record of another kind under an id the link already held", async () => {
    // Two kinds the host keeps, one relation to both: Ada is served the app a1 and no workspace at all.
    const doc = linking() as ReturnType<typeof linking> & { kinds: Record<string, Record<string, unknown>> };
    doc.kinds["workspace"] = { host: "workspaces", label: "{name}", fields: { name: { type: "string", required: true } } };
    doc.kinds["pin"]!["edges"] = { target: { to: ["app", "workspace"], cardinality: "one" } };
    (doc as unknown as { policy: { sees: { kinds: string[] }[] } }).policy.sees.forEach((sight) => sight.kinds.push("workspace"));
    const both: HostManifest = { collections: { ...manifest.collections, workspaces: { fields: { name: "string" }, acts: [] } } };
    const made = compileDocument(doc, { system: systemDeclaration({ manifest: both, hashes: [declarationHash(doc)], app: "app_yours" }), app: "app_yours" });
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    const app = made.app as GraviewApp<AnySchema>;
    const host = new (class extends FakeHost implements KindHost {
      override async read(seat: Principal, kind: string, ids: readonly string[]): Promise<readonly (HostRecord | null)[]> {
        const answered = await super.read(seat, kind, ids);
        return kind === "app" ? answered : ids.map(() => null);
      }
    })();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const store = storeOf(app);
    const handler = await createStoreHandler({ app, store, seatOf: () => ada, kindHost: host, kindHostName: "Graview Cloud" });
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const pin = pinOf(store)["id"] as string;
    const post = (target: string) => handler.handle(at("/graview/ops", "ada", { method: "POST", body: JSON.stringify({ calls: [{ name: "edit-pin", args: { id: pin, target } }] }) }));
    expect((await post("app:a1")).status).toBe(200);
    expect((await post("workspace:a1")).status).toBe(409);
    expect(pinOf(store)["target"]).toBe("app:a1");
  });
});
