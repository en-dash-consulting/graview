import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import { HOST_ADDRESS, holdHostRecords, hostLinkedRecords, Store, type AnySchema, type GraviewApp, type LinkedRecordAnswer, type Principal } from "@graview/core";
import { askLinks } from "@graview/core/linked";
import { bindKindHost, declarationHash, hostLinkJudge, systemDeclaration, type HostManifest, type HostRecord, type KindHost } from "@graview/core/host";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";
import "@graview/core/field-sight";

/*
 * A LINKED HOST RECORD READS THE SAME IN AND OUT OF THE SEAT'S WINDOW
 * (Graview HQ feature:f-host-links-after-0-3-5). A seat's window of a kind
 * its host keeps stops at 500 records. A pin that links a record past that
 * cut reads by its name where the seat is served it, as one within the
 * window does, and "no access" where it is not — whether the host does not
 * answer it for the seat or the declaration's sight keeps it from the seat
 * — never its name. A store that lets its server judge those links (a
 * page's) may not be the server.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: "string", stage: "string", secret: "string" }, acts: [] } } };

const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  roles: ["member", "guest"],
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true }, stage: { type: "string" }, secret: { type: "string" } } },
    pin: { fields: { note: { type: "string" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin", writes: ["note"] } },
  policy: {
    grants: [{ roles: ["member", "guest"], mutations: "*" }],
    sees: [
      // A member is served only the apps that are live: one the host answers is still kept from her when it is a draft.
      { roles: ["member"], kinds: ["app"], where: { field: "stage", is: ["live"] } },
      { roles: ["member", "guest"], kinds: ["pin"] },
      { roles: ["guest"], kinds: ["app"] },
    ],
  },
};

function compiled(): GraviewApp<AnySchema> {
  const made = compileDocument(doc as never, { system: systemDeclaration({ manifest, hashes: [declarationHash(doc as never)], app: "app_yours" }), app: "app_yours" });
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const ada: Principal = { kind: "human", id: "ada", name: "Ada", roles: ["member"] };
const bo: Principal = { kind: "human", id: "bo", name: "Bo", roles: ["guest"] };
const SEATS: Record<string, Principal> = { ada, bo };

/** Six hundred apps, every one live but a draft at 560, past the cut. */
const many = (): HostRecord[] => Array.from({ length: 600 }, (_, at) => ({ id: `a${at}`, fields: at === 560 ? { name: "Hidden draft", stage: "draft" } : { name: `App ${at}`, stage: "live" }, version: "1" }));

/** A host that answers each seat its own apps, every one in its window's order, and keeps what it was asked. */
class ManyHost implements KindHost {
  readonly asked: { readonly call: string; readonly seat: string | undefined; readonly ids?: readonly string[] }[] = [];
  readonly apps = new Map<string, HostRecord[]>();
  deadlineMs = 200;
  manifest(): HostManifest {
    return manifest;
  }
  async read(seat: Principal, _kind: string, ids: readonly string[]): Promise<readonly (HostRecord | null)[]> {
    this.asked.push({ call: "read", seat: seat.id, ids });
    return ids.map((id) => (this.apps.get(seat.id ?? "") ?? []).find((one) => one.id === id) ?? null);
  }
  async find(seat: Principal): Promise<{ records: readonly HostRecord[] }> {
    this.asked.push({ call: "find", seat: seat.id });
    return { records: this.apps.get(seat.id ?? "") ?? [] };
  }
  async act(): Promise<{ ok: true }> {
    return { ok: true };
  }
}

const at = (path: string, who: string) => new Request(`https://yours.example${path}`, { headers: { authorization: who, "content-type": "application/json" } });
const settle = async () => {
  for (let tries = 0; tries < 60; tries++) await new Promise((done) => setTimeout(done, 1));
};

async function handlerWith(host: ManyHost) {
  const app = compiled();
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  const handler = await createStoreHandler({ app, store, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? ada, kindHost: host, kindHostName: "Graview Cloud" });
  return { app, store, handler };
}

/** A socket as a page opens it, and what its page reads of a link from the window it was sent. */
async function page(app: GraviewApp<AnySchema>, handler: Awaited<ReturnType<typeof handlerWith>>["handler"], who: string) {
  const heard: LiveServerMessage[] = [];
  const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) });
  if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
  connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
  await settle();
  let cid = 0;
  const call = async (calls: unknown[]) => {
    connection.receive(JSON.stringify({ t: "call", cid: `c${++cid}`, batch: `batch:${who}:${cid}`, calls }));
    await settle();
    return heard.filter((message) => message.t === "ack" || message.t === "refused").at(-1) as Extract<LiveServerMessage, { t: "ack" | "refused" }>;
  };
  /** What this page reads of a link to the app `id`, from every part of the window it was sent, folded as a page folds them. */
  const reads = (id: string): LinkedRecordAnswer => {
    const pageStore = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), hostLinksJudgedByServer: true, principal: SEATS[who]! });
    const held = holdHostRecords(pageStore.graph, ["app"]);
    for (const message of heard) if (message.t === "host") held.fold((({ t: _t, ...part }) => part)(message));
    return hostLinkedRecords(pageStore, undefined).answerNow({ address: HOST_ADDRESS, kind: "app", id });
  };
  return { heard, call, reads };
}

const labelOf = (answer: LinkedRecordAnswer) => (answer && !("denied" in answer) ? answer.label : answer);

/** Pins written on the server store, each link to the host's records judged as the seat linking it, as the server judges one. */
async function pinned(store: Store<AnySchema>, app: GraviewApp<AnySchema>, host: KindHost, seat: Principal, links: readonly string[]): Promise<string[]> {
  const binding = bindKindHost(app, host, { name: "Graview Cloud" });
  const made: string[] = [];
  for (const link of links) {
    store.applyAll([{ name: "add-pin", args: { note: link } }], { author: seat });
    const pin = (store.graph.nodesOfKind("pin" as never) as unknown as { id: string; note: string }[]).find((one) => one.note === link)!.id;
    const calls = [{ name: "edit-pin", args: { id: pin, app: `app:${link}` } }];
    store.applyAll(calls, { author: seat, links: await askLinks(store, calls, { author: seat, host: hostLinkJudge(binding, store, seat) }) });
    made.push(pin);
  }
  return made;
}

describe("a linked host record reads the same in and out of the seat's window", () => {
  it("reads by its name past the cut, as one within the window does", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    const { app, store, handler } = await handlerWith(host);
    await pinned(store, app, host, ada, ["a10", "a550"]);
    const before = host.asked.length;
    const forAda = await page(app, handler, "ada");
    expect(labelOf(forAda.reads("a10"))).toBe("App 10");
    expect(labelOf(forAda.reads("a550"))).toBe("App 550");
    // Past the cut, only what her records link was read, by id and as her.
    const byId = host.asked.slice(before).filter((one) => one.call === "read" && one.seat === "ada").flatMap((one) => one.ids ?? []);
    expect(byId).toEqual(["a550"]);
  });

  it("reads by its name past the cut when it is linked while the page is open", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    host.apps.set("bo", many());
    const { app, store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: bo });
    const pin = (store.graph.nodesOfKind("pin" as never)[0] as unknown as { id: string }).id;
    const forAda = await page(app, handler, "ada");
    const forBo = await page(app, handler, "bo");
    expect(forAda.reads("a550")).toBeNull();
    expect((await forBo.call([{ name: "edit-pin", args: { id: pin, app: "app:a550" } }])).t).toBe("ack");
    await settle();
    expect(labelOf(forBo.reads("a550"))).toBe("App 550");
    expect(labelOf(forAda.reads("a550"))).toBe("App 550");
  });

  it("reads no access past the cut where the seat may not read it, never its name", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    // Bo, a guest, is served every app, the draft too, and one of his own the host never answers for Ada.
    host.apps.set("bo", [...many(), { id: "b1", fields: { name: "Bo's own", stage: "live" }, version: "1" }]);
    const { app, store, handler } = await handlerWith(host);
    await pinned(store, app, host, bo, ["a560", "b1"]);
    const forAda = await page(app, handler, "ada");
    // The draft: the host answers it for her, the declaration's sight keeps it from her.
    expect(forAda.reads("a560")).toEqual({ denied: true });
    // Bo's own: the host does not answer it for her.
    expect(forAda.reads("b1")).toEqual({ denied: true });
    const heard = JSON.stringify(forAda.heard);
    expect(heard).not.toContain("Hidden draft");
    expect(heard).not.toContain("Bo's own");
    // Bo reads both by name, as he is served them.
    const forBo = await page(app, handler, "bo");
    expect(labelOf(forBo.reads("a560"))).toBe("Hidden draft");
    expect(labelOf(forBo.reads("b1"))).toBe("Bo's own");
  });

  it("reads no access past the cut, never its name, when one she may not read is linked while her page is open", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    host.apps.set("bo", [...many(), { id: "b1", fields: { name: "Bo's own", stage: "live" }, version: "1" }]);
    const { app, store, handler } = await handlerWith(host);
    store.applyAll([{ name: "add-pin", args: { note: "One" } }, { name: "add-pin", args: { note: "Two" } }], { author: bo });
    const [one, two] = (store.graph.nodesOfKind("pin" as never) as unknown as { id: string }[]).map((pin) => pin.id);
    const forAda = await page(app, handler, "ada");
    const forBo = await page(app, handler, "bo");
    expect((await forBo.call([{ name: "edit-pin", args: { id: one, app: "app:a560" } }])).t).toBe("ack");
    expect((await forBo.call([{ name: "edit-pin", args: { id: two, app: "app:b1" } }])).t).toBe("ack");
    await settle();
    expect(forAda.reads("a560")).toEqual({ denied: true });
    expect(forAda.reads("b1")).toEqual({ denied: true });
    const heard = JSON.stringify(forAda.heard);
    expect(heard).not.toContain("Hidden draft");
    expect(heard).not.toContain("Bo's own");
  });

  it("is sent nothing of a record past the cut the host says changed, where the seat is not served it", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    host.apps.set("bo", [...many(), { id: "b1", fields: { name: "Bo's own", stage: "live" }, version: "1" }]);
    const { app, handler } = await handlerWith(host);
    const forAda = await page(app, handler, "ada");
    const sent = forAda.heard.length;
    await handler.hostChanged({ kind: "app", ids: ["b1"] });
    await settle();
    expect(JSON.stringify(forAda.heard.slice(sent))).not.toContain("b1");
    expect(forAda.reads("b1")).toBeNull();
  });

  it("is not read past the cut for a reader from a link an editor has not published", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    host.apps.set("bo", many());
    const publishing = { ...doc, publishing: { mode: "on-publish", working: ["member"] } };
    const made = compileDocument(publishing as never, { system: systemDeclaration({ manifest, hashes: [declarationHash(publishing as never)], app: "app_yours" }), app: "app_yours" });
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    const app = made.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}) });
    const handler = await createStoreHandler({ app, store, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? ada, kindHost: host, kindHostName: "Graview Cloud" });
    const forBo = await page(app, handler, "bo");
    const forAda = await page(app, handler, "ada");
    await forAda.call([{ name: "add-pin", args: { note: "A draft" } }]);
    const pin = (store.graph.nodesOfKind("pin" as never)[0] as unknown as { id: string }).id;
    expect((await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:a550" } }])).t).toBe("ack");
    await settle();
    expect(labelOf(forAda.reads("a550"))).toBe("App 550");
    // Bo reads what was published: the draft's link is no question to ask of the host as him, on the change or on a fresh page.
    expect(host.asked.some((one) => one.call === "read" && one.seat === "bo")).toBe(false);
    await page(app, handler, "bo");
    expect(host.asked.some((one) => one.call === "read" && one.seat === "bo")).toBe(false);
    expect(forBo.reads("a550")).toBeNull();
  });

  it("is not read past the cut for a pin the seat is not served", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    host.apps.set("bo", many());
    const { app, store, handler } = await handlerWith(host);
    await pinned(store, app, host, bo, ["a550"]);
    // Ada is served no pin at all: the link it holds is no question to ask of the host as her.
    const sightless = { ...ada, roles: [] as string[] };
    SEATS["cy"] = { ...sightless, id: "ada" };
    try {
      const forCy = await page(app, handler, "cy");
      expect(host.asked.some((one) => one.call === "read" && one.seat === "ada")).toBe(false);
      expect(forCy.reads("a550")).toBeNull();
    } finally {
      delete SEATS["cy"];
    }
  });
});

describe("a store whose server judges its links to the host's records", () => {
  const pageStore = (app: GraviewApp<AnySchema>, extra: Record<string, unknown> = {}) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), hostLinksJudgedByServer: true, ...extra });

  it("is a page's own, and is made as one", () => {
    expect(() => pageStore(compiled())).not.toThrow();
  });

  it("is refused where it would serve others", async () => {
    const app = compiled();
    await expect(createStoreHandler({ app, store: pageStore(app), seatOf: () => ada, kindHost: new ManyHost() })).rejects.toThrow(/hostLinksJudgedByServer/);
    await expect(createStoreHandler({ app, store: pageStore(app), seatOf: () => ada })).rejects.toThrow(/hostLinksJudgedByServer/);
  });

  it("is refused where it would be handed the host's judge, or judge links itself", async () => {
    const app = compiled();
    const store = pageStore(app);
    store.applyAll([{ name: "add-pin", args: { note: "A pin" } }], { author: ada });
    const pin = (store.graph.nodesOfKind("pin" as never)[0] as unknown as { id: string }).id;
    const binding = bindKindHost(app, new ManyHost());
    await expect(askLinks(store, [{ name: "edit-pin", args: { id: pin, app: "app:a1" } }], { author: ada, host: hostLinkJudge(binding, store, ada) })).rejects.toThrow(/hostLinksJudgedByServer/);
    expect(() => pageStore(app, { refusesLinkTo: () => undefined })).toThrow(/hostLinksJudgedByServer/);
  });
});
