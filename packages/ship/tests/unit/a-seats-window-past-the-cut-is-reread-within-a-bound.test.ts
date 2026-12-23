import { afterEach, describe, expect, it, vi } from "vitest";
import { compileDocument } from "@graview/core/check";
import { HOST_ADDRESS, holdHostRecords, hostLinkedRecords, PUBLISH, Store, type AnySchema, type GraviewApp, type LinkedRecordAnswer, type Principal } from "@graview/core";
import { askLinks } from "@graview/core/linked";
import { bindKindHost, declarationHash, hostLinkJudge, HOST_PAST_CUT_FRESH_MS, HOST_PAST_CUT_MOST, systemDeclaration, type HostManifest, type HostRecord, type KindHost } from "@graview/core/host";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";
import "@graview/core/field-sight";

/*
 * A SEAT'S WINDOW PAST THE CUT IS READ AGAIN WITHIN A BOUND (Graview HQ
 * feature:f-host-window-rereads-bounded). Each socket whose window of a
 * host's kind is cut at the most re-read, on every reread, every host
 * record its served records link past the cut, with no upper bound. A
 * reread now reads at most HOST_PAST_CUT_MOST of them by id, those never
 * read and those grown old first, and keeps the rest from its last read as
 * that seat; and a reader's link that a publish brings is read at the
 * publish, not a reread later. Only links on records the seat is served
 * are ever asked of the host, as that seat.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: "string", stage: "string" }, acts: [] } } };

const document = (publishing?: Record<string, unknown>) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  roles: ["member", "guest"],
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true }, stage: { type: "string" } } },
    pin: { fields: { note: { type: "string" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin", writes: ["note"] } },
  policy: {
    grants: [{ roles: ["member", "guest"], mutations: "*" }],
    sees: [{ roles: ["member", "guest"], kinds: ["pin", "app"] }],
  },
  ...(publishing ? { publishing } : {}),
});

function compiled(publishing?: Record<string, unknown>): GraviewApp<AnySchema> {
  const doc = document(publishing);
  const made = compileDocument(doc as never, { system: systemDeclaration({ manifest, hashes: [declarationHash(doc as never)], app: "app_yours" }), app: "app_yours" });
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const ada: Principal = { kind: "human", id: "ada", name: "Ada", roles: ["member"] };
const bo: Principal = { kind: "human", id: "bo", name: "Bo", roles: ["guest"] };
// Served no pin: whatever a pin links is no question to ask of the host as him.
const cy: Principal = { kind: "human", id: "cy", name: "Cy", roles: [] };
const SEATS: Record<string, Principal> = { ada, bo, cy };

/** Two thousand live apps, past the cut from 500 on. */
const many = (): HostRecord[] => Array.from({ length: 2000 }, (_, at) => ({ id: `a${at}`, fields: { name: `App ${at}`, stage: "live" }, version: "1" }));

class ManyHost implements KindHost {
  readonly asked: { readonly call: string; readonly seat: string | undefined; readonly ids?: readonly string[] }[] = [];
  readonly apps = new Map<string, HostRecord[]>();
  deadlineMs = 200;
  // No timer of its own in a test: a reread is asked for by hand.
  rereadEveryMs = 3_600_000;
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
  /**
   * The reread the timer asks for, as a page that stays open meets it: the
   * handler's interval moved on by one period, so it fires exactly once
   * however slowly a loaded machine lets what follows run, then waited for,
   * and every read it starts let land.
   */
  async reread(): Promise<void> {
    const finds = this.asked.filter((one) => one.call === "find").length;
    vi.advanceTimersByTime(this.rereadEveryMs);
    for (let tries = 0; tries < 400 && this.asked.filter((one) => one.call === "find").length === finds; tries++) await new Promise((done) => setTimeout(done, 5));
    await settle();
  }
  /** The ids read by id as this seat since `from`. */
  readById(seat: string, from = 0): string[] {
    return this.asked.slice(from).filter((one) => one.call === "read" && one.seat === seat).flatMap((one) => one.ids ?? []);
  }
}

const at = (path: string, who: string) => new Request(`https://yours.example${path}`, { headers: { authorization: who, "content-type": "application/json" } });
const settle = async () => {
  for (let tries = 0; tries < 60; tries++) await new Promise((done) => setTimeout(done, 1));
};

async function handlerWith(host: ManyHost, app = compiled()) {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}) });
  const handler = await createStoreHandler({ app, store, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? ada, kindHost: host, kindHostName: "Graview Cloud" });
  return { app, store, handler };
}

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
  const reads = (id: string): LinkedRecordAnswer => {
    const pageStore = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), hostLinksJudgedByServer: true, principal: SEATS[who]! });
    const held = holdHostRecords(pageStore.graph, ["app"]);
    for (const message of heard) if (message.t === "host") held.fold((({ t: _t, ...part }) => part)(message));
    return hostLinkedRecords(pageStore, undefined).answerNow({ address: HOST_ADDRESS, kind: "app", id });
  };
  return { heard, call, reads };
}

const labelOf = (answer: LinkedRecordAnswer) => (answer && !("denied" in answer) ? answer.label : answer);

/** Pins written on the server store, each link judged as the seat linking it. */
async function pinned(store: Store<AnySchema>, app: GraviewApp<AnySchema>, host: KindHost, seat: Principal, links: readonly string[]): Promise<void> {
  const binding = bindKindHost(app, host, { name: "Graview Cloud" });
  for (const link of links) {
    store.applyAll([{ name: "add-pin", args: { note: link } }], { author: seat });
    const pin = (store.graph.nodesOfKind("pin" as never) as unknown as { id: string; note: string }[]).find((one) => one.note === link)!.id;
    const calls = [{ name: "edit-pin", args: { id: pin, app: `app:${link}` } }];
    store.applyAll(calls, { author: seat, links: await askLinks(store, calls, { author: seat, host: hostLinkJudge(binding, store, seat) }) });
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe("a seat's window past the cut, read again", () => {
  it(`reads at most ${HOST_PAST_CUT_MOST} linked records by id each time, never-read first, and keeps the rest from the last read`, async () => {
    // The handler's own interval, held to the test's clock: a period passes only when a reread below moves it on, so a
    // loaded machine's slow settle never lets a second reread land inside one counted (the bound is per reread).
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-12-21T08:00:00Z"));
    const host = new ManyHost();
    // The timer's reread: each one fired by its own interval and waited for below, never asked by hand.
    host.rereadEveryMs = 150;
    host.apps.set("ada", many());
    const { app, store, handler } = await handlerWith(host);
    // 450 links past the cut: more than one reread may read.
    const links = Array.from({ length: 450 }, (_, at) => `a${600 + at}`);
    await pinned(store, app, host, ada, links);

    let from = host.asked.length;
    const forAda = await page(app, handler, "ada");
    const reads: number[] = [];
    reads.push(host.readById("ada", from).length);
    for (let reread = 0; reread < 3; reread++) {
      from = host.asked.length;
      await host.reread();
      reads.push(host.readById("ada", from).length);
    }
    // Every read within the bound; every link read once, and nothing read again while it is fresh.
    for (const count of reads) expect(count).toBeLessThanOrEqual(HOST_PAST_CUT_MOST);
    expect(reads.reduce((sum, count) => sum + count, 0)).toBe(450);
    expect(reads.at(-1)).toBe(0);
    // What was kept still reads by name.
    for (const link of [links[0]!, links[200]!, links[449]!]) expect(labelOf(forAda.reads(link))).toBe(`App ${link.slice(1)}`);

    // Grown old, they are read again, within the bound.
    vi.setSystemTime(new Date(Date.now() + HOST_PAST_CUT_FRESH_MS + 1000));
    from = host.asked.length;
    await host.reread();
    expect(host.readById("ada", from)).toHaveLength(HOST_PAST_CUT_MOST);
    expect(labelOf(forAda.reads(links[449]!))).toBe("App 1049");
  });

  it("keeps what the host said changed past the cut, and never sends back an older read of it", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    const { app, store, handler } = await handlerWith(host);
    await pinned(store, app, host, ada, ["a700"]);
    const forAda = await page(app, handler, "ada");
    expect(labelOf(forAda.reads("a700"))).toBe("App 700");
    host.apps.get("ada")![700] = { id: "a700", fields: { name: "Renamed", stage: "live" }, version: "2" };
    await handler.hostChanged({ kind: "app", ids: ["a700"] });
    await settle();
    expect(labelOf(forAda.reads("a700"))).toBe("Renamed");
    await handler.hostChanged({ kind: "app" });
    await settle();
    expect(labelOf(forAda.reads("a700"))).toBe("Renamed");
  });

  it("reads again what was kept past the cut when the host says the kind changed, so a renamed or withdrawn record is not served as it was", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    const { app, store, handler } = await handlerWith(host);
    await pinned(store, app, host, ada, ["a700", "a701"]);
    const forAda = await page(app, handler, "ada");
    expect(labelOf(forAda.reads("a700"))).toBe("App 700");
    host.apps.get("ada")![700] = { id: "a700", fields: { name: "Renamed", stage: "live" }, version: "2" };
    // Withdrawn from her: the host answers it no longer.
    host.apps.set("ada", host.apps.get("ada")!.filter((one) => one.id !== "a701"));
    await handler.hostChanged({ kind: "app", seat: ada });
    await settle();
    expect(labelOf(forAda.reads("a700"))).toBe("Renamed");
    expect(forAda.reads("a701")).toEqual({ denied: true });
  });
});

describe("a reader's link past the cut, published", () => {
  it("reads by name right after the publish, before any reread", async () => {
    const host = new ManyHost();
    host.apps.set("ada", many());
    host.apps.set("bo", many());
    const app = compiled({ mode: "on-publish", working: ["member"] });
    const { handler } = await handlerWith(host, app);
    const forBo = await page(app, handler, "bo");
    const forAda = await page(app, handler, "ada");
    await forAda.call([{ name: "add-pin", args: { note: "Soon" } }]);
    const pin = (forAda.heard.flatMap((message) => (message.t === "ack" ? message.ops : [])).flatMap((op) => op.primitives).find((one) => one.op === "add-node") as { node: { id: string } }).node.id;
    expect((await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:a550" } }])).t).toBe("ack");
    expect(forBo.reads("a550")).toBeNull();
    expect((await forAda.call([{ name: PUBLISH, args: {} }])).t).toBe("ack");
    await settle();
    expect(labelOf(forBo.reads("a550"))).toBe("App 550");
  });

  it("asks the host nothing as a reader who is not served the record that links it", async () => {
    const host = new ManyHost();
    for (const who of ["ada", "cy"]) host.apps.set(who, many());
    const app = compiled({ mode: "on-publish", working: ["member"] });
    const { handler } = await handlerWith(host, app);
    const forCy = await page(app, handler, "cy");
    const forAda = await page(app, handler, "ada");
    await forAda.call([{ name: "add-pin", args: { note: "Soon" } }]);
    const pin = (forAda.heard.flatMap((message) => (message.t === "ack" ? message.ops : [])).flatMap((op) => op.primitives).find((one) => one.op === "add-node") as { node: { id: string } }).node.id;
    await forAda.call([{ name: "edit-pin", args: { id: pin, app: "app:a550" } }]);
    await forAda.call([{ name: PUBLISH, args: {} }]);
    await settle();
    await handler.hostChanged({ kind: "app" });
    await settle();
    expect(host.readById("cy")).toEqual([]);
    expect(forCy.reads("a550")).toBeNull();
    expect(JSON.stringify(forCy.heard)).not.toContain("App 550");
  });
});
