// @vitest-environment jsdom
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { afterEach, describe, expect, it } from "vitest";
import { mountWorkerView } from "../../src/host/view.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello } from "../../src/protocol.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * A VIEW IS PUSHED AGAIN ONLY FOR A CHANGE THAT REACHES IT (HQ
 * feature:f-hq-feels-laggy).
 *
 * A worker view was handed every record it reads again on every change to
 * the store: on a factory's headquarters a lease renewed every few minutes
 * handed the Roadmap — features and areas, no lease — its thousand
 * features again. A change reaches a view when it touches a record of a
 * kind it is handed, or one a computed value it is handed reads, or a link
 * from or to one; anything else pushes it nothing. Where which records a
 * seat sees could turn on any change, every change is pushed, as before.
 */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  posted: { message: unknown; transfer: unknown[] }[] = [];
  constructor(readonly url: string) {
    FakeWorker.made.push(this);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    this.posted.push({ message, transfer });
  }
  terminate() {}
  say(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
}
Object.assign(window, { Worker: FakeWorker });
Object.assign(window.URL, { createObjectURL: () => "blob:https://host.example/1", revokeObjectURL: () => undefined });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const doc = (sight?: unknown) => ({
  format: "graview-document",
  formatVersion: 1,
  name: "Factory",
  kinds: {
    feature: { fields: { name: { type: "string", required: true } }, edges: { partOf: { to: ["area"], cardinality: "one" } }, computed: { demand: { expr: "sum(in('became'), votes)" } } },
    request: { fields: { name: { type: "string", required: true } }, edges: { became: { to: ["feature"] }, votedBy: { to: ["person"] } }, computed: { votes: { expr: "count(out('votedBy'))" } } },
    area: { fields: { name: { type: "string", required: true } } },
    person: { fields: { name: { type: "string", required: true } } },
    lease: { fields: { name: { type: "string", required: true }, until: { type: "string" } } },
  },
  acts: {
    renew: { title: "Renew", on: "lease", args: { until: { type: "string", required: true } }, effects: [{ set: { until: "$until" } }] },
    rename: { title: "Rename", on: "person", args: { to: { type: "string", required: true } }, effects: [{ set: { name: "$to" } }] },
  },
  ...(sight ? { roles: ["member"], policy: { grants: [{ roles: "*", mutations: "*" }], sees: sight } } : {}),
});

function opened(sight?: unknown) {
  const compiled = compileDocument(doc(sight), { today: () => "2026-12-11" });
  if (!compiled.ok) throw new Error(`the document compiles: ${JSON.stringify(compiled.findings.filter((f) => f.severity === "error"))}`);
  const app = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "f1", kind: "feature", name: "Lists stay quick" },
        { id: "a1", kind: "area", name: "Lists" },
        { id: "r1", kind: "request", name: "Quicker lists" },
        { id: "p1", kind: "person", name: "Ada" },
        { id: "l1", kind: "lease", name: "A lease", until: "2026-12-11T10:00:00Z" },
      ] as never,
      edges: [
        { kind: "partOf", from: "f1", to: "a1" },
        { kind: "became", from: "r1", to: "f1" },
        { kind: "votedBy", from: "r1", to: "p1" },
      ] as never,
    },
  });
}
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
const roadmap: WorkerViewManifest = { name: "roadmap", title: "Roadmap", attach: "home", cardinality: "many", reads: { kinds: ["feature", "area"], edges: ["partOf"] } } as WorkerViewManifest;

const live: { dispose(): void }[] = [];
afterEach(() => {
  for (const one of live.splice(0)) one.dispose();
  FakeWorker.made = [];
  document.body.replaceChildren();
});

async function mounted(store: Store<AnySchema>, principal: Principal = owner, manifest: WorkerViewManifest = roadmap) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const view = mountWorkerView(element, { manifest, worker: { script: "/* the view */" }, store, principal });
  live.push(view);
  // The view starts once its computed values can be worked out.
  for (let tries = 0; tries < 100 && FakeWorker.made.length === 0; tries++) await wait(10);
  const worker = FakeWorker.made.at(-1)!;
  worker.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
  const hello = worker.posted[0]!.message as HostHello;
  const port = worker.posted[0]!.transfer[0] as MessagePort;
  const pushed: GuestProps[] = [];
  port.onmessage = (event) => {
    const data = event.data as { type?: string; beat?: number; push?: number; props?: GuestProps };
    if (data.type === "heartbeat") port.postMessage({ type: "heartbeat", nonce: hello.nonce, beat: data.beat });
    if (data.type === "props" && data.props) pushed.push(data.props);
    if (data.type === "props" && typeof data.push === "number") port.postMessage({ type: "pushed", nonce: hello.nonce, push: data.push, ms: 3 });
  };
  await wait(60);
  expect(pushed.length).toBeGreaterThan(0);
  return pushed;
}

const demandOf = (props: GuestProps | undefined) => (props?.nodes?.find((node) => node.id === "f1") as { demand?: unknown } | undefined)?.demand;

describe("a worker view on the page", () => {
  it("is pushed nothing for a lease renewed, when it reads no lease and nothing it reads reads one", async () => {
    const store = opened();
    const pushed = await mounted(store);
    const before = pushed.length;
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T11:00:00Z" } });
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T12:00:00Z" } });
    await wait(60);
    expect(pushed.length).toBe(before);
  });

  it("is pushed again for a change to a kind its records' computed values read, and handed what they read now", async () => {
    const store = opened();
    const pushed = await mounted(store);
    expect(demandOf(pushed.at(-1))).toBe(1);
    const before = pushed.length;
    store.apply({ name: "rename", args: { id: "p1", to: "Ada L." } });
    await wait(60);
    expect(pushed.length).toBeGreaterThan(before);
    // A person's name moves no vote, and the view is handed the same demand.
    expect(demandOf(pushed.at(-1))).toBe(1);
  });

  it("is pushed every change where the seat does not see every record whole", async () => {
    // A member sees every kind but the leases: which records a seat sees is the store's to say, on any change.
    const store = opened([{ roles: ["member"], kinds: ["feature", "area", "request", "person"] }]);
    const pushed = await mounted(store, { kind: "human", id: "u:member", roles: ["member"] });
    const before = pushed.length;
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T11:00:00Z" } }, { author: { kind: "system", id: "system" } as Principal });
    await wait(60);
    expect(pushed.length).toBeGreaterThan(before);
  });
});
