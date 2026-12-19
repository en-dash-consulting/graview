// @vitest-environment jsdom
import type { AnySchema, Principal, Store, ViewerState } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkManifest, type WorkerViewManifest } from "../../src/host/manifest.js";
import { keptUnder } from "../../src/host/total.js";
import { mountWorkerView, type WorkerView } from "../../src/host/view.js";
import { hereRefusal } from "../../src/here.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello } from "../../src/protocol.js";
import { openShowroom, showroom, staff } from "./showroom.js";

/**
 * WHAT A VIEW KEEPS IS ITS SEAT'S WHERE RECORDS ARE. A view's values
 * (`graview.mine`) and its place in the address (`graview.here`) are its
 * seat's where some records are read only by some members. One that names an
 * act, where every member sees every record, keeps its own there.
 */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  port: MessagePort | undefined;
  nonce = "";
  props: GuestProps[] = [];
  answers: { id: number; ok: boolean; value?: string | null; reason?: string }[] = [];
  constructor() {
    FakeWorker.made.push(this);
    setTimeout(() => this.onmessage?.({ data: { graview: "guest-ready", protocol: GUEST_PROTOCOL } } as MessageEvent), 0);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    this.nonce = (message as HostHello).nonce;
    this.port = transfer[0] as MessagePort;
    this.port.onmessage = ({ data }) => {
      if (data.type === "heartbeat") this.say({ type: "heartbeat", beat: data.beat });
      if (data.type === "mine-answer" || data.type === "answer") this.answers.push(data);
      if (data.type !== "props") return;
      this.props.push(data.props);
      this.say({ type: "pushed", push: data.push, ms: 1 });
    };
  }
  say(message: object) {
    this.port?.postMessage({ nonce: this.nonce, ...message });
  }
  terminate() {
    this.port?.close();
  }
}
Object.assign(window, { Worker: FakeWorker });
Object.assign(window.URL, { createObjectURL: () => "blob:https://host.example/1", revokeObjectURL: () => undefined });

const mounted: WorkerView[] = [];
afterEach(() => {
  for (const one of mounted.splice(0)) one.dispose();
  document.body.replaceChildren();
  FakeWorker.made = [];
});
const CARS: WorkerViewManifest = { name: "cars", title: "The cars", attach: "car", cardinality: "many" };
const ACTS: WorkerViewManifest = { ...CARS, acts: ["retire-car"] };

function keeper(): ViewerState {
  const kept = new Map<string, Map<string, string>>();
  return {
    read: async (view) => Object.fromEntries(kept.get(view) ?? []),
    write: async (view, key, value) => {
      const values = kept.get(view) ?? new Map<string, string>();
      kept.set(view, values);
      if (value === null) values.delete(key);
      else values.set(key, value);
      return { ok: true };
    },
  };
}
async function drawn(store: unknown, manifest: WorkerViewManifest, state: ViewerState, address: { value: string | undefined }, principal: Principal = staff) {
  const element = document.createElement("div");
  document.body.append(element);
  const seen = store as Store<AnySchema>;
  const made = FakeWorker.made.length;
  const view = mountWorkerView(element, {
    worker: { script: "/* the view */" },
    manifest,
    store: seen,
    principal,
    input: () => ({ nodes: seen.seenBy(principal).graph.nodesOfKind("car" as never) as never }),
    viewerState: () => state,
    here: () => ({ value: address.value, set: (value) => void (address.value = value) }),
  });
  mounted.push(view);
  await vi.waitFor(() => expect(FakeWorker.made.length).toBeGreaterThan(made));
  const worker = FakeWorker.made.at(-1)!;
  await vi.waitFor(() => expect(worker.props.length).toBeGreaterThan(0));
  const asks = async (message: object) => {
    const id = worker.answers.length + 1;
    worker.say({ id, ...message });
    await vi.waitFor(() => expect(worker.answers.length).toBeGreaterThanOrEqual(id));
    return worker.answers.at(-1)!;
  };
  return { worker, asks, first: () => worker.props[0]! };
}

describe("a view that may act where every member sees every record", () => {
  it("begins with values and a place of its own, and finds its seat's again where it is drawn for one", async () => {
    const [state, address] = [keeper(), { value: undefined as string | undefined }];
    const before = await drawn(showroom(), ACTS, state, address);
    await before.asks({ type: "mine", op: "set", key: "tab", value: "fees" });
    before.worker.say({ type: "here", value: "fees" });
    await vi.waitFor(() => expect(address.value).toBeDefined());
    const after = await drawn(openShowroom(), ACTS, state, address);
    expect(after.first().mine).toEqual({});
    expect(after.first().here).toBeUndefined();
    expect(await after.asks({ type: "mine", op: "get", key: "tab" })).toMatchObject({ ok: true, value: null });
    const again = await drawn(showroom(), ACTS, state, address);
    expect(again.first()).toMatchObject({ mine: { tab: "fees" }, here: "fees" });
  });

  it("begins as on a first visit over a host's store from an earlier version", async () => {
    const state = keeper();
    await state.write("cars", "tab", "fees");
    expect((await drawn(openShowroom(), ACTS, state, { value: undefined })).first().mine).toEqual({});
  });

  it("keeps its own between drawings, in an address that reads as it wrote it", async () => {
    const [state, address] = [keeper(), { value: "members" as string | undefined }];
    const one = await drawn(openShowroom(), ACTS, state, address);
    expect(one.first().here).toBe("members");
    await one.asks({ type: "mine", op: "set", key: "tab", value: "fees" });
    one.worker.say({ type: "here", value: "fees" });
    await vi.waitFor(() => expect(address.value).toBe("fees"));
    expect((await drawn(openShowroom(), ACTS, state, address)).first()).toMatchObject({ mine: { tab: "fees" }, here: "fees" });
  });
});

describe("a view that names no act", () => {
  it("finds its values again in any app, and its place is its seat's", async () => {
    const [state, address] = [keeper(), { value: undefined as string | undefined }];
    const before = await drawn(showroom(), CARS, state, address);
    await before.asks({ type: "mine", op: "set", key: "tab", value: "fees" });
    const reads = await drawn(openShowroom(), CARS, state, address);
    expect(reads.first().mine).toEqual({ tab: "fees" });
    reads.worker.say({ type: "here", value: "fees" });
    await vi.waitFor(() => expect(address.value).toBeDefined());
    expect((await drawn(openShowroom(), ACTS, state, address)).first().here).toBeUndefined();
  });

  it("with nothing kept writes its place as it says it", async () => {
    const address = { value: undefined as string | undefined };
    const one = await drawn(openShowroom(), CARS, keeper(), address);
    one.worker.say({ type: "here", value: "members" });
    await vi.waitFor(() => expect(address.value).toBe("members"));
  });
});

describe("the name a host keeps them under", () => {
  it("is the view's, or that and :apart, and 69 characters at most", () => {
    const longest = "a".repeat(63);
    const manifest = { ...ACTS, name: longest };
    expect(checkManifest(manifest, openShowroom() as never)).toEqual([]);
    expect(checkManifest({ ...manifest, name: `${longest}a` }, openShowroom() as never)).not.toEqual([]);
    expect(keptUnder(openShowroom() as never, manifest)).toBe(`${longest}:apart`);
    expect(keptUnder(openShowroom() as never, manifest)).toHaveLength(69);
    expect(keptUnder(showroom() as never, manifest)).toBe(longest);
  });
});

describe("a place", () => {
  it("does not begin with the mark the host writes", () => {
    expect(hereRefusal("~members")).toMatch(/does not begin with/);
  });
});
