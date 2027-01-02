// @vitest-environment jsdom
import { Store } from "@graview/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { FAST_START_MS, PACE_CEILING, fitBudget, forgetStart, keepStart, keptStart, paceOf } from "../../src/host/device-pace.js";
import { mountWorkerView, type WorkerViewFailureFacts, type WorkerViewLimits } from "../../src/host/view.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";

/**
 * A WORKER VIEW'S DRAW BUDGET FITS THE DEVICE (Roadmap
 * f-view-budget-fits-device). The time a view has over a push (`pushMs`)
 * and the page's time drawing it (`drawMs`) were fixed, so the slowest
 * devices lost their views first. The page measures its first worker's
 * start — from `new Worker` to its ready — once, keeps it, and gives every
 * view its base times that pace: 1 for a start of 60 ms or under, up to 4.
 * The host's own base is honored, the counts never scale, and the sentence
 * a stopped view is given names the budget it was actually held to. The
 * worker here is a stand-in the test speaks for, saying ready when the test
 * says; the real start, in a real browser, is `guest-sandbox
 * --transport=limits`.
 */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  posted: { message: unknown; transfer: unknown[] }[] = [];
  terminated = false;
  constructor(readonly url: string) {
    FakeWorker.made.push(this);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    this.posted.push({ message, transfer });
  }
  terminate() {
    this.terminated = true;
  }
  say(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
}
Object.assign(window, { Worker: FakeWorker });
Object.assign(window.URL, { createObjectURL: () => "blob:https://host.example/1", revokeObjectURL: () => undefined });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (done: () => boolean, ms = 3_000) => {
  for (const start = performance.now(); !done() && performance.now() - start < ms; ) await wait(10);
};
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never });
const manifest = { name: "packages", title: "The packages", attach: "package", cardinality: "many", reads: { kinds: ["offer"], edges: ["includes"] } } as const;

const live: { dispose(): void }[] = [];
beforeEach(() => forgetStart(window));
afterEach(() => {
  for (const one of live.splice(0)) one.dispose();
  FakeWorker.made = [];
  document.body.replaceChildren();
  forgetStart(window);
});

/** A view mounted, whose worker says ready after `startMs` of the page's time; its runtime, which the test speaks for, answers heartbeats and acks each push unless told not to. */
async function started(limits: WorkerViewLimits, runtime: { readonly startMs?: number; readonly acks?: boolean | { readonly ms: number } } = {}) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const failures: { reason: string; detail?: string; facts?: WorkerViewFailureFacts }[] = [];
  const view = mountWorkerView(element, {
    manifest,
    worker: { script: "/* the view */" },
    store: store(),
    principal: lin,
    limits: { silentMs: 5_000, ...limits },
    onFailure: (reason, detail, facts) => failures.push({ reason, ...(detail ? { detail } : {}), ...(facts ? { facts } : {}) }),
  });
  live.push(view);
  const worker = FakeWorker.made.at(-1)!;
  if (runtime.startMs) await wait(runtime.startMs);
  worker.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
  const hello = worker.posted[0]!.message as HostHello;
  const port = worker.posted[0]!.transfer[0] as MessagePort;
  port.onmessage = (event) => {
    const data = event.data as { type?: string; beat?: number; push?: number };
    if (data.type === "heartbeat") port.postMessage({ type: "heartbeat", nonce: hello.nonce, beat: data.beat });
    if (data.type === "props" && typeof data.push === "number" && runtime.acks !== false) port.postMessage({ type: "pushed", nonce: hello.nonce, push: data.push, ms: typeof runtime.acks === "object" ? runtime.acks.ms : 3 });
  };
  const say = (message: Record<string, unknown>) => port.postMessage({ ...message, nonce: hello.nonce });
  return { view, failures, worker, say };
}

describe("the pace a start says", () => {
  it("is 1 for a fast start — 60 ms or under — so a fast device keeps today's guard", () => {
    expect(paceOf(0)).toBe(1);
    expect(paceOf(12)).toBe(1);
    expect(paceOf(FAST_START_MS)).toBe(1);
  });

  it("grows with the start, to a tenth, and never past the ceiling of 4", () => {
    expect(paceOf(90)).toBe(1.5);
    expect(paceOf(120)).toBe(2);
    expect(paceOf(144)).toBe(2.4);
    expect(paceOf(240)).toBe(PACE_CEILING);
    expect(paceOf(5_000)).toBe(PACE_CEILING);
    expect(paceOf(Number.NaN)).toBe(1);
  });

  it("fits the host's own base, not only the defaults, and leaves the counts alone", () => {
    expect(fitBudget({ pushMs: 1_000, drawMs: 100 }, 2.4)).toEqual({ pushMs: 2_400, drawMs: 240 });
    /* Graview Cloud's 3 000 / 300 is scaled too, never past four times. */
    expect(fitBudget({ pushMs: 3_000, drawMs: 300 }, 4)).toEqual({ pushMs: 12_000, drawMs: 1_200 });
    expect(fitBudget({ pushMs: 1_000, drawMs: 100, messages: 120, maxNodes: 5_000 }, 4)).toEqual({ pushMs: 4_000, drawMs: 400, messages: 120, maxNodes: 5_000 });
  });

  it("is measured once a page and kept: the first start wins, until it is forgotten", () => {
    const page = {};
    expect(keptStart(page)).toBeUndefined();
    expect(keepStart(page, 150)).toBe(150);
    expect(keepStart(page, 2)).toBe(150);
    expect(keptStart(page)).toBe(150);
    forgetStart(page);
    expect(keepStart(page, 2)).toBe(2);
  });
});

describe("a worker view's draw budget", () => {
  it("is the host's base on a page whose worker started fast, and says so when the view is slow", async () => {
    const { view, failures } = await started({ pushMs: 200 }, { acks: false });
    await until(() => failures.length > 0);
    expect(view.pace).toBe(1);
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than 200 ms to draw what it was shown." });
  });

  it("is four times the base on a page whose worker took four times a fast start or longer, and the sentence names the budget used", async () => {
    const { view, failures } = await started({ pushMs: 200 }, { startMs: FAST_START_MS * PACE_CEILING + 40, acks: false });
    expect(view.pace).toBe(PACE_CEILING);
    /* Within the base it would have been stopped at; it is not. */
    await wait(350);
    expect(failures).toEqual([]);
    await until(() => failures.length > 0, 2_000);
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than 800 ms to draw what it was shown." });
  });

  it("keeps a view whose listeners take longer than the base but not the fitted budget", async () => {
    const { failures } = await started({ pushMs: 200 }, { startMs: FAST_START_MS * PACE_CEILING + 40, acks: { ms: 450 } });
    await wait(300);
    expect(failures).toEqual([]);
  });

  it("is named, beside a stop, as the budget the push was held to, with the view's own time over it", async () => {
    const { failures } = await started({ pushMs: 200 }, { startMs: FAST_START_MS * PACE_CEILING + 40, acks: { ms: 900 } });
    await until(() => failures.length > 0, 2_000);
    expect(failures[0]).toMatchObject({ reason: "slow", facts: { viewMs: 900, limitMs: 800, hidden: false, awayMs: 0 } });
  });

  it("is not spent while the page is hidden: a push waiting past the fitted budget there is timed afresh once it is shown", async () => {
    let state: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    try {
      /* Its worker started again after the stop (HQ feature:f-view-stopped-after-phone-wakes) never says ready: that stop says the first one's numbers. */
      const { view, failures, worker } = await started({ pushMs: 200, readyMs: 700 }, { startMs: FAST_START_MS * PACE_CEILING + 40, acks: false });
      expect(view.pace).toBe(PACE_CEILING);
      state = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
      await wait(1_000);
      expect(worker.terminated).toBe(false);
      state = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
      await wait(500);
      expect(worker.terminated).toBe(false);
      await until(() => failures.length > 0, 3_000);
      expect(worker.terminated).toBe(true);
      expect(failures[0]).toMatchObject({ reason: "start", facts: { retried: { reason: "slow", hidden: true, limitMs: 800 } } });
      expect(failures[0]!.facts!.retried!.awayMs).toBeGreaterThanOrEqual(900);
      expect(failures[0]!.facts!.retried!.shownMs).toBeGreaterThanOrEqual(800);
    } finally {
      Reflect.deleteProperty(document, "visibilityState");
    }
  });

  it("is measured once a page: the second view's worker is not measured, and is given the pace the first one said", async () => {
    const first = await started({ pushMs: 200 }, { startMs: FAST_START_MS * PACE_CEILING + 40 });
    expect(first.view.pace).toBe(PACE_CEILING);
    const second = await started({ pushMs: 200 }, { acks: false });
    expect(second.view.pace).toBe(PACE_CEILING);
    await until(() => second.failures.length > 0, 2_000);
    expect(second.failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than 800 ms to draw what it was shown." });
  });

  it("never fits the message allowance: a flood is a flood on a slow device too", async () => {
    const { failures, worker, say } = await started({ messages: 20, messageWindowMs: 1_000 }, { startMs: FAST_START_MS * PACE_CEILING + 40 });
    for (let i = 0; i < 500; i += 1) say({ type: "style", sheets: [`.x${i} { color: red }`] });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "flood", detail: "It sent more than 20 messages in 1,000 ms." });
    expect(worker.terminated).toBe(true);
  });

  it("is undefined until the worker has said ready", () => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const view = mountWorkerView(element, { manifest, worker: { script: "/* the view */" }, store: store(), principal: lin });
    live.push(view);
    expect(view.pace).toBeUndefined();
  });
});

/*
 * A VIEW'S FIRST DRAWING IS HELD TO THE CEILING. The pace is read off the
 * worker's start, a thread of its own, while the host draws on the page's
 * main thread: a runner or a phone whose main thread is slower than its
 * worker start says lost a long list's first drawing (a changelog of 1,200
 * releases took 147 ms to draw where the budget said 100). What the view
 * first draws, until it has answered its first push, is the page asking it
 * to show what it holds, its size held by maxNodes: it may take the
 * ceiling's budget, as the slowest device's would. What it draws after is
 * held to the budget as fitted.
 */
describe("a view's first drawing", () => {
  /* Each element the view marks `data-heavy` takes the page 1 ms to draw. */
  const heavy = () => {
    const set = Element.prototype.setAttribute;
    return vi.spyOn(Element.prototype, "setAttribute").mockImplementation(function (this: Element, name: string, value: string) {
      if (name === "data-heavy") for (const until = performance.now() + 1; performance.now() < until; );
      return set.call(this, name, value);
    });
  };
  let id = 0;
  const rows = (many: number) => ({ id: `list-${(id += 1)}`, type: 1, element: "ul", attributes: {}, children: Array.from({ length: many }, () => ({ id: `row-${(id += 1)}`, type: 1, element: "li", attributes: { "data-heavy": "" }, children: [] })) });

  /*
   * The two drawings that must pass take about twice drawMs, and the ceiling
   * allows four times it: room for a loaded runner, whose page draws slower
   * than the 1 ms each row asks.
   */
  it("may take longer than drawMs, up to the ceiling's budget, and is drawn whole", async () => {
    const spy = heavy();
    try {
      const { view, failures, say } = await started({ drawMs: 40 });
      expect(view.pace).toBe(1);
      say({ type: "render", records: [[0, "~", rows(80), 0]] });
      await until(() => view.shadow.querySelectorAll("li").length === 80 || failures.length > 0);
      expect(failures).toEqual([]);
      expect(view.shadow.querySelectorAll("li")).toHaveLength(80);
    } finally {
      spy.mockRestore();
    }
  });

  it("is not charged to what the view draws next: a small batch right after a first drawing past drawMs is drawn", async () => {
    const spy = heavy();
    try {
      const { view, failures, say } = await started({ drawMs: 40 });
      say({ type: "render", records: [[0, "~", rows(80), 0]] });
      await until(() => view.element.hasAttribute("data-worker-view-drawn") || failures.length > 0);
      say({ type: "render", records: [[0, "~", { id: "after", type: 1, element: "p", attributes: {}, children: [] }, 1]] });
      await until(() => view.shadow.querySelector("p") !== null || failures.length > 0);
      expect(failures).toEqual([]);
      expect(view.shadow.querySelector("p")).not.toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it("is the only one: once the view has answered a push, a batch past drawMs is stopped as slow", async () => {
    const spy = heavy();
    try {
      const { view, failures, say } = await started({ drawMs: 15 });
      say({ type: "render", records: [[0, "~", rows(2), 0]] });
      await until(() => view.element.hasAttribute("data-worker-view-drawn"));
      say({ type: "render", records: [[0, "~", rows(30), 0]] });
      await until(() => failures.length > 0);
      expect(failures[0]).toMatchObject({ reason: "slow", detail: "What it drew took this page longer than the 15 ms of any one second a view may take to draw." });
    } finally {
      spy.mockRestore();
    }
  });

  it("is held to the ceiling's budget all the same: past it, it is stopped as slow, and the sentence names that budget", async () => {
    const spy = heavy();
    try {
      const { failures, say } = await started({ drawMs: 5 });
      say({ type: "render", records: [[0, "~", rows(40), 0]] });
      await until(() => failures.length > 0);
      expect(failures[0]).toMatchObject({ reason: "slow", detail: `What it first drew took this page longer than the ${5 * PACE_CEILING} ms a view's first drawing may take.` });
    } finally {
      spy.mockRestore();
    }
  });
});
