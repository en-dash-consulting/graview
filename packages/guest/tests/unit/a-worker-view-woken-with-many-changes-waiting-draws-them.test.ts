// @vitest-environment jsdom
import { Store } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { erin, lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { mountWorkerView, type WorkerViewFailureFacts, type WorkerViewLimits } from "../../src/host/view.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";

/**
 * A WORKER VIEW WOKEN WITH MANY CHANGES WAITING DRAWS THEM (Graview HQ
 * feature:f-view-stopped-after-phone-wakes). A phone put an app away for
 * hours; back, its page took in what changed meanwhile one change at a
 * time, and the host pushed the home's view each of them. A view's worker
 * draws one push after another, so the tenth push waited for the nine
 * before it, and the push clock, which starts each push afresh as the page
 * is shown, charged that wait to the view: it was stopped as slow, and the
 * plain page drawn in its place. A large app's home on a throttled page,
 * the same, is `pnpm verify large-app`.
 *
 * So the host keeps one push in the view's hands at a time: what changes
 * while the view draws one is pushed once it has answered, as it stands
 * then. And a view stopped by its clocks soon after its page was shown
 * again is started once more before the plain page is drawn: once, never
 * again, and a view stuck in a loop is still stopped.
 *
 * The worker here is a stand-in the test speaks for, drawing one push
 * after another as a worker's one thread does, each taking `drawsMs`.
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
  for (const start = Date.now(); !done() && Date.now() - start < ms; ) await wait(10);
};
const manifest = { name: "packages", title: "The packages", attach: "package", cardinality: "many", reads: { kinds: ["offer"], edges: ["includes"] } } as const;

const live: { dispose(): void }[] = [];
afterEach(() => {
  for (const one of live.splice(0)) one.dispose();
  FakeWorker.made = [];
  document.body.replaceChildren();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "visibilityState");
});

/** The page put away and shown again, as a phone's browser does it: no freeze said, its clock moved on at once. */
function pageClock() {
  const real = performance.now.bind(performance);
  let ahead = 0;
  vi.spyOn(window.performance, "now").mockImplementation(() => real() + ahead);
  let state: DocumentVisibilityState = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  return {
    hide() {
      state = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    },
    show() {
      state = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    },
    jump(ms: number) {
      ahead += ms;
    },
  };
}

type Runtime = {
  /** How long the view takes over each push, one after another. */
  readonly drawsMs?: number;
  /**
   * It stops answering at all, as a view stuck in a loop does: in every
   * worker from its first push, or in the first worker from its `from`th
   * push (and, `again`, in every worker started after it from its first).
   */
  readonly spins?: "always" | { readonly from: number; readonly again?: boolean };
};

/** A view whose runtime the test speaks for, in every worker it is started in. */
function mounted(limits: WorkerViewLimits, runtime: Runtime = {}) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const store = new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never });
  const failures: { reason: string; detail?: string; facts?: WorkerViewFailureFacts }[] = [];
  const view = mountWorkerView(element, {
    manifest,
    worker: { script: "/* the view */" },
    store,
    principal: lin,
    limits: { silentMs: 5_000, ...limits },
    onFailure: (reason, detail, facts) => failures.push({ reason, ...(detail ? { detail } : {}), ...(facts ? { facts } : {}) }),
  });
  live.push(view);
  /* Every push each worker was handed, when, and the summary of the first package it showed. */
  const handed: { worker: number; push: number; summary: unknown }[] = [];
  const started = new Set<FakeWorker>();
  const start = (worker: FakeWorker, index: number) => {
    started.add(worker);
    worker.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
    const hello = worker.posted[0]!.message as HostHello;
    const port = worker.posted[0]!.transfer[0] as MessagePort;
    const queue: number[] = [];
    let busy = false;
    let given = 0;
    const spinning = (at: number) => {
      const spins = runtime.spins;
      if (spins === undefined) return false;
      if (spins === "always") return true;
      return index === 0 ? at >= spins.from : spins.again === true;
    };
    const next = () => {
      const push = queue.shift();
      if (push === undefined) return void (busy = false);
      busy = true;
      given += 1;
      if (spinning(given)) return;
      setTimeout(() => {
        if (worker.terminated) return;
        port.postMessage({ type: "pushed", nonce: hello.nonce, push, ms: runtime.drawsMs ?? 1 });
        next();
      }, runtime.drawsMs ?? 1);
    };
    port.onmessage = (event) => {
      const data = event.data as { type?: string; beat?: number; push?: number; props?: { nodes?: { id: string; summary?: unknown }[] } };
      if (data.type === "heartbeat" && !(busy && spinning(given))) port.postMessage({ type: "heartbeat", nonce: hello.nonce, beat: data.beat });
      if (data.type === "props" && typeof data.push === "number") {
        handed.push({ worker: index, push: data.push, summary: data.props?.nodes?.find((node) => node.id === "package:start")?.summary });
        queue.push(data.push);
        if (!busy) next();
      }
    };
  };
  /* Each worker the view is started in is started as the first was. */
  const watch = window.setInterval(() => {
    FakeWorker.made.forEach((worker, index) => {
      if (!started.has(worker)) start(worker, index);
    });
  }, 5);
  live.push({ dispose: () => window.clearInterval(watch) });
  FakeWorker.made.forEach((worker, index) => start(worker, index));
  /* A change made by another session, in a task of its own, as a page takes in what changed while it was away. */
  const changed = (times: number) =>
    (async () => {
      for (let at = 1; at <= times; at += 1) {
        store.apply({ name: "set-summary", args: { packageId: "package:start", summary: `Change ${at}` } }, { author: erin });
        await wait(1);
      }
    })();
  return { view, failures, handed, changed, workers: () => FakeWorker.made };
}

describe("a worker view woken with many changes waiting", () => {
  it("draws them, when each takes the view most of its time and they come one after another as the page is shown again", async () => {
    const clock = pageClock();
    const { failures, handed, changed, view, workers } = mounted({ pushMs: 300 }, { drawsMs: 120 });
    await until(() => handed.length > 0);
    await wait(150);
    clock.hide();
    clock.jump(10 * 3_600_000);
    clock.show();
    await changed(12);
    await wait(900);
    expect(failures).toEqual([]);
    expect(view.element.hasAttribute("data-worker-view-failed")).toBe(false);
    /* Drawn by the worker it had, not started again. */
    expect(workers()).toHaveLength(1);
    /* What it was last handed is what stands now. */
    expect(handed.at(-1)!.summary).toBe("Change 12");
  });

  it("is handed a change made while it draws once it has answered, as it stands then, never a push behind another", async () => {
    const { failures, handed, changed } = mounted({ pushMs: 1_000 }, { drawsMs: 80 });
    await until(() => handed.length > 0);
    await wait(100);
    const before = handed.length;
    await changed(20);
    await wait(400);
    expect(failures).toEqual([]);
    const after = handed.slice(before);
    /* Twenty changes in 20 ms, a view that takes 80 ms over each: a handful of pushes, not twenty. */
    expect(after.length).toBeLessThanOrEqual(4);
    expect(after.at(-1)!.summary).toBe("Change 20");
  });

  it("is still stopped when it loops forever, the plain page drawn, and says what the push waited", async () => {
    const { failures, workers, view } = mounted({ pushMs: 200 }, { spins: "always" });
    await until(() => failures.length > 0);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than 200 ms to draw what it was shown.", facts: { hidden: false, limitMs: 200 } });
    expect(workers()).toHaveLength(1);
    expect(workers()[0]!.terminated).toBe(true);
    expect(view.element.getAttribute("data-worker-view-failed")).toBe("slow");
  });

  it("is started once more when its clock stops it soon after the page is shown again, and draws", async () => {
    const clock = pageClock();
    const { failures, handed, changed, workers, view } = mounted({ pushMs: 200 }, { spins: { from: 2 } });
    await until(() => handed.length > 0);
    await wait(50);
    clock.hide();
    clock.jump(10 * 3_600_000);
    clock.show();
    await changed(1);
    await until(() => workers().length > 1);
    await wait(400);
    expect(workers()).toHaveLength(2);
    expect(workers()[0]!.terminated).toBe(true);
    expect(workers()[1]!.terminated).toBe(false);
    expect(failures).toEqual([]);
    expect(view.element.hasAttribute("data-worker-view-failed")).toBe(false);
    expect(handed.filter((one) => one.worker === 1).at(-1)!.summary).toBe("Change 1");
  });

  it("is started once more at most: stuck in a loop after the page is shown again, it is stopped the second time, the first stop's numbers beside the second's", async () => {
    const clock = pageClock();
    const { failures, handed, changed, workers, view } = mounted({ pushMs: 200 }, { spins: { from: 2, again: true } });
    await until(() => handed.length > 0);
    await wait(50);
    clock.hide();
    clock.jump(10 * 3_600_000);
    clock.show();
    await changed(1);
    await until(() => workers().length > 1);
    /* Put away and shown again while the one started again draws: it is not started a third time. */
    clock.hide();
    clock.jump(60_000);
    clock.show();
    await until(() => failures.length > 0, 4_000);
    await wait(500);
    expect(workers()).toHaveLength(2);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({ reason: "slow", facts: { limitMs: 200, retried: { reason: "slow", limitMs: 200 } } });
    /* The first stop came soon after the page was shown again, and says how soon. */
    expect(failures[0]!.facts!.retried!.shownMs).toBeGreaterThanOrEqual(200);
    expect(failures[0]!.facts!.retried!.shownMs).toBeLessThan(2_000);
    expect(failures[0]!.facts!.retried!.waitedMs).toBeGreaterThanOrEqual(200);
    expect(view.element.getAttribute("data-worker-view-failed")).toBe("slow");
  });

  it("is not started again when its clock stops it long after the page was shown again", async () => {
    const clock = pageClock();
    const { failures, handed, changed, workers } = mounted({ pushMs: 200 }, { spins: { from: 2 } });
    await until(() => handed.length > 0);
    await wait(50);
    clock.hide();
    clock.jump(10 * 3_600_000);
    clock.show();
    clock.jump(120_000);
    await changed(1);
    await until(() => failures.length > 0);
    await wait(100);
    expect(workers()).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0]!.facts!.retried).toBeUndefined();
  });
});
