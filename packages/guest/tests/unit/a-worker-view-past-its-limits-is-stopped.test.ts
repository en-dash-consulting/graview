// @vitest-environment jsdom
import { Store } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { mountWorkerView, type WorkerViewFailureFacts, type WorkerViewLimits } from "../../src/host/view.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";

/**
 * A WORKER VIEW PAST ITS LIMITS IS STOPPED, AND THE PLAIN FACE IS DRAWN IN
 * ITS PLACE (FR-94). The host caps a view's source, the nodes it draws, the
 * messages it sends a second and the time it takes over each push of what
 * it is shown. Past any of them the worker is terminated, the plain face of
 * what the view was shown — its title and each record's label — is drawn
 * in the region, and `onFailure` hears the reason and a sentence saying it.
 * The worker here is a stand-in the test speaks for; a real view that
 * spins, floods and draws 100 000 nodes, in Chromium, WebKit and Firefox,
 * is `guest-sandbox --transport=limits`.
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
/* By the wall clock, not the page's: a test below moves the page's clock on (`pageClock`). */
const until = async (done: () => boolean, ms = 3_000) => {
  for (const start = Date.now(); !done() && Date.now() - start < ms; ) await wait(10);
};
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never });
const manifest = { name: "packages", title: "The packages", attach: "package", cardinality: "many", reads: { kinds: ["offer"], edges: ["includes"] } } as const;

const live: { dispose(): void }[] = [];
afterEach(() => {
  for (const one of live.splice(0)) one.dispose();
  FakeWorker.made = [];
  document.body.replaceChildren();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "visibilityState");
});

/**
 * THE PAGE PUT AWAY, AS A BROWSER PUTS IT: hidden (`visibilityState` and
 * `visibilitychange`), or frozen (`freeze`, `resume`). Its clock moves on
 * by what the test says, half a second at a time as a hidden page's
 * slowed timers tick, while the test waits only long enough for each tick to run.
 */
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
    freeze: () => document.dispatchEvent(new Event("freeze")),
    resume: () => document.dispatchEvent(new Event("resume")),
    /* At once, no tick of the page's between. */
    jump(ms: number) {
      ahead += ms;
    },
    async pass(ms: number) {
      for (let gone = 0; gone < ms; gone += 500) {
        ahead += Math.min(500, ms - gone);
        await wait(25);
      }
    },
  };
}

/** A view past its ready, whose runtime the test speaks for: it answers heartbeats, and acks each push unless told not to. */
function started(limits: WorkerViewLimits, runtime: { readonly acks?: boolean | { readonly ms: number } } = {}, script = "/* the view */") {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const failures: { reason: string; detail?: string; at: number; facts?: WorkerViewFailureFacts }[] = [];
  const problems: { said: string; code: string }[] = [];
  const view = mountWorkerView(element, {
    manifest,
    worker: { script },
    store: store(),
    principal: lin,
    limits: { silentMs: 5_000, ...limits },
    onFailure: (reason, detail, facts) => failures.push({ reason, ...(detail ? { detail } : {}), at: performance.now(), ...(facts ? { facts } : {}) }),
    onProblem: (said, { code }) => problems.push({ said, code }),
  });
  live.push(view);
  const worker = FakeWorker.made.at(-1);
  if (!worker) return { view, failures, problems };
  worker.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
  const hello = worker.posted[0]!.message as HostHello;
  const port = worker.posted[0]!.transfer[0] as MessagePort;
  const pushes: number[] = [];
  port.onmessage = (event) => {
    const data = event.data as { type?: string; beat?: number; push?: number };
    if (data.type === "heartbeat") port.postMessage({ type: "heartbeat", nonce: hello.nonce, beat: data.beat });
    if (data.type === "props" && typeof data.push === "number") {
      pushes.push(data.push);
      if (runtime.acks !== false) port.postMessage({ type: "pushed", nonce: hello.nonce, push: data.push, ms: typeof runtime.acks === "object" ? runtime.acks.ms : 3 });
    }
  };
  const say = (message: Record<string, unknown>) => port.postMessage({ ...message, nonce: hello.nonce });
  return { view, failures, problems, worker, say, pushes, readyAt: performance.now() };
}

/** The plain face's records, as the region draws them. */
const face = (view: { shadow: ShadowRoot }) => [...view.shadow.querySelectorAll("[data-graview-fallback] li")].map((item) => item.textContent);

describe("a worker view past its limits", () => {
  it("is never started when its code is longer than maxSourceBytes, and its plain face is drawn", async () => {
    const { view, failures } = started({ maxSourceBytes: 1_000 }, {}, "x".repeat(1_001));
    await until(() => failures.length > 0);
    expect(FakeWorker.made).toHaveLength(0);
    expect(failures[0]).toMatchObject({ reason: "source", detail: "Its code is longer than the 1,000 bytes a view may be." });
    expect(face(view)).toEqual(expect.arrayContaining(["A way in", "Team coaching"]));
    expect(view.element.getAttribute("data-worker-view-failed")).toBe("source");
  });

  it("is not stopped when it draws more than maxNodes: what fits stays drawn, and a notice says it is too large until it fits again", async () => {
    const { view, failures, problems, worker, say } = started({ maxNodes: 50 });
    let id = 0;
    const many = { id: `n${(id += 1)}`, type: 1, element: "ul", attributes: {}, children: Array.from({ length: 200 }, () => ({ id: `n${(id += 1)}`, type: 1, element: "li", attributes: {}, children: [] })) };
    say!({ type: "render", records: [[0, "~", many, 0]] });
    const notice = () => view.shadow.querySelector("[data-graview-too-large]");
    await until(() => notice() !== null);
    expect(view.shadow.querySelectorAll("li")).toHaveLength(49);
    expect(notice()?.textContent).toBe("This view is too large to show in full, so only what fits is shown: a view may draw 50 things at once.");
    expect(notice()?.getAttribute("role")).toBe("status");
    expect(problems.filter(({ code }) => code === "view-too-large")).toHaveLength(1);
    expect(failures).toEqual([]);
    expect(worker!.terminated).toBe(false);
    expect(view.element.hasAttribute("data-worker-view-failed")).toBe(false);
    expect(view.shadow.querySelector("[data-graview-fallback]")).toBeNull();
    /* The view draws less: once everything it draws fits, the notice goes. */
    say!({ type: "render", records: [[1, "~", 0], [0, "~", { id: "few", type: 1, element: "ul", attributes: {}, children: [{ id: "one", type: 1, element: "li", attributes: {}, children: [] }] }, 0]] });
    await until(() => notice() === null);
    expect(notice()).toBeNull();
    expect(view.shadow.querySelectorAll("li")).toHaveLength(1);
    expect(failures).toEqual([]);
  });

  it("is stopped as slow when its first message holds more to draw than the host may draw in a first drawing's budget (drawMs times the ceiling), and the rest is left undrawn", async () => {
    const { view, failures, worker, say } = started({ drawMs: 50 });
    const long = "margin: 1px; color: red; ".repeat(150);
    const records: unknown[] = [[0, "~", { id: "churn", type: 1, element: "div", attributes: {}, children: [] }, 0]];
    for (let i = 0; i < 5_000; i += 1) records.push([3, "churn", "style", `${long}padding: ${i % 50}px`, 2]);
    const began = performance.now();
    say!({ type: "render", records });
    await until(() => failures.length > 0, 5_000);
    /* The clock that stopped it is the one it is told of, by its own number: not the push's 1,000 ms (Roadmap f-view-budget-fair-to-visitors). */
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "What it first drew took this page longer than the 200 ms a view's first drawing may take." });
    expect(worker!.terminated).toBe(true);
    expect(face(view)).toContain("The whole thing");
    /* The page was held for about the first drawing's budget, not for the 5 000 style records. */
    expect(performance.now() - began).toBeLessThan(1_000);
  });

  it("is stopped when it floods the host with messages, at the allowance", async () => {
    const { failures, worker, say } = started({ messages: 20, messageWindowMs: 1_000 });
    for (let i = 0; i < 500; i += 1) say!({ type: "style", sheets: [`.x${i} { color: red }`] });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "flood", detail: "It sent more than 20 messages in 1,000 ms." });
    expect(worker!.terminated).toBe(true);
  });

  it("is stopped as slow when it never says it drew a push, within pushMs and one interval of it", async () => {
    const { failures, worker, readyAt } = started({ pushMs: 200 }, { acks: false });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than 200 ms to draw what it was shown." });
    expect(failures[0]!.at - readyAt!).toBeGreaterThanOrEqual(180);
    expect(failures[0]!.at - readyAt!).toBeLessThan(200 + 50 + 250);
    expect(worker!.terminated).toBe(true);
  });

  it("is stopped as slow when its runtime says its listeners took longer than pushMs", async () => {
    const { failures } = started({ pushMs: 200 }, { acks: { ms: 450 } });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "slow" });
  });

  it("is kept when it draws each push in time, however long it lives", async () => {
    const { failures, view, pushes } = started({ pushMs: 100 });
    for (let i = 0; i < 6; i += 1) {
      view.update();
      await wait(60);
    }
    expect(failures).toEqual([]);
    expect(pushes!.length).toBeGreaterThanOrEqual(2);
  });

  it("is not stopped when its page is hidden for 30 s while a push waits, and its push is timed afresh once the page is shown", async () => {
    const clock = pageClock();
    const { failures, worker, say, pushes } = started({ pushMs: 300 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.hide();
    await clock.pass(30_000);
    expect(failures).toEqual([]);
    clock.show();
    /* Shown again, it has its whole budget afresh: within it, it is kept. */
    await wait(100);
    expect(failures).toEqual([]);
    say!({ type: "pushed", push: pushes![0], ms: 0.27 });
    await wait(80);
    expect(failures).toEqual([]);
    expect(worker!.terminated).toBe(false);
  });

  it("is not charged a freeze partway through a push its runtime then says took that long", async () => {
    const clock = pageClock();
    const { failures, say, pushes } = started({ pushMs: 200 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.freeze();
    await clock.pass(5_000);
    clock.resume();
    say!({ type: "pushed", push: pushes![0], ms: 5_000.27 });
    await wait(80);
    expect(failures).toEqual([]);
  });

  it("is still stopped when it loops forever on a page that was hidden, once the page is shown, started once more and stopped again, and says what the push waited", async () => {
    const clock = pageClock();
    const { failures, worker, pushes } = started({ pushMs: 200 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.hide();
    await clock.pass(30_000);
    clock.show();
    /* Stopped soon after the page was shown again, it is started once more (HQ feature:f-view-stopped-after-phone-wakes), and loops there too. */
    await until(() => FakeWorker.made.length > 1);
    expect(worker!.terminated).toBe(true);
    expect(failures).toEqual([]);
    const again = FakeWorker.made[1]!;
    again.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
    const port = again.posted[0]!.transfer[0] as MessagePort;
    const nonce = (again.posted[0]!.message as HostHello).nonce;
    port.onmessage = (event) => {
      const data = event.data as { type?: string; beat?: number };
      if (data.type === "heartbeat") port.postMessage({ type: "heartbeat", nonce, beat: data.beat });
    };
    await until(() => failures.length > 0);
    expect(failures).toHaveLength(1);
    expect(FakeWorker.made).toHaveLength(2);
    expect(again.terminated).toBe(true);
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than 200 ms to draw what it was shown." });
    const first = failures[0]!.facts!.retried!;
    expect(first).toMatchObject({ reason: "slow", hidden: true, limitMs: 200 });
    expect(first.awayMs).toBeGreaterThanOrEqual(30_000);
    expect(first.waitedMs).toBeGreaterThanOrEqual(30_200);
    expect(first.shownMs).toBeGreaterThanOrEqual(200);
    expect(first.viewMs).toBeUndefined();
  });

  it("is still stopped when it loops forever on a page that stays hidden, by the longer clock a hidden page allows", async () => {
    const clock = pageClock();
    const { failures, worker, pushes } = started({ pushMs: 200 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.hide();
    await clock.pass(40_000);
    expect(failures).toEqual([]);
    await clock.pass(22_000);
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "slow", detail: "It took longer than the 60,000 ms a view may take while its page is hidden to draw what it was shown." });
    expect(failures[0]!.facts).toMatchObject({ hidden: true, limitMs: 60_000 });
    expect(worker!.terminated).toBe(true);
  });

  it("is still charged its own time over a push on a hidden page that never slept, since its worker runs there at its pace", async () => {
    const clock = pageClock();
    const { failures, say, pushes } = started({ pushMs: 200 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.hide();
    await clock.pass(5_000);
    say!({ type: "pushed", push: pushes![0], ms: 4_500 });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "slow", facts: { viewMs: 4_500, hidden: true, limitMs: 200 } });
  });

  it("is still stopped when it loops forever on a page shown now and then, by the hidden clock summed over every hidden spell", async () => {
    const clock = pageClock();
    const { failures, pushes } = started({ pushMs: 300 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.hide();
    await clock.pass(50_000);
    clock.show();
    await wait(60);
    expect(failures).toEqual([]);
    clock.hide();
    await clock.pass(12_000);
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "slow", facts: { hidden: true, limitMs: 60_000 } });
  });

  it("is still stopped when it loops forever on a page glanced at now and then, its hidden spells holding no tick of their own", async () => {
    const clock = pageClock();
    const { failures, pushes } = started({ pushMs: 300 }, { acks: false });
    await until(() => pushes!.length > 0);
    for (let spell = 0; spell < 8 && failures.length === 0; spell += 1) {
      clock.hide();
      clock.jump(59_000);
      clock.show();
      await wait(40);
    }
    expect(failures[0]).toMatchObject({ reason: "slow", facts: { hidden: true, limitMs: 60_000 } });
  });

  it("is still stopped when it loops forever on a hidden page frozen again and again between its ticks, by what passed before each freeze", async () => {
    const clock = pageClock();
    const { failures, pushes } = started({ pushMs: 300 }, { acks: false });
    await until(() => pushes!.length > 0);
    clock.hide();
    for (let spell = 0; spell < 10 && failures.length === 0; spell += 1) {
      clock.jump(9_000);
      clock.freeze();
      clock.jump(300_000);
      clock.resume();
      await wait(5);
    }
    expect(failures[0]).toMatchObject({ reason: "slow", facts: { hidden: true, limitMs: 60_000 } });
  });

  it("says, beside a stop, the view's own time, the push's wait, whether the page was hidden and how long it had been open", async () => {
    const { failures } = started({ pushMs: 200 }, { acks: { ms: 450.5 } });
    await until(() => failures.length > 0);
    const facts = failures[0]!.facts!;
    expect(facts).toMatchObject({ viewMs: 450.5, hidden: false, awayMs: 0, limitMs: 200 });
    expect(facts.waitedMs).toBeGreaterThanOrEqual(0);
    expect(facts.sinceLoadMs).toBeGreaterThan(0);
  });

  it("says how long the page had been open and whether it was hidden beside a stop no push was waiting on", async () => {
    const { failures, say } = started({ messages: 20, messageWindowMs: 1_000 });
    for (let i = 0; i < 500; i += 1) say!({ type: "style", sheets: [`.x${i} { color: red }`] });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "flood", facts: { hidden: false } });
    expect(failures[0]!.facts!.sinceLoadMs).toBeGreaterThan(0);
    expect(failures[0]!.facts!.waitedMs).toBeUndefined();
  });

  it("is stopped when it throws before it draws anything, and the engine's words are said", async () => {
    const { failures, worker } = started({});
    worker!.onerror?.({ message: "ReferenceError: grapview is not defined" } as unknown as Event);
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "error", detail: "It failed before it drew anything: ReferenceError: grapview is not defined" });
  });

  it("keeps what the view threw from the host page, which it says as the view's own and need not hear again as its own error", async () => {
    const { failures, worker } = started({});
    let kept = false;
    worker!.onerror?.({ message: "Error: The board could not be drawn", preventDefault: () => (kept = true) } as unknown as Event);
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "error" });
    expect(kept).toBe(true);
  });

  it("draws what the host says in its place, or nothing, when the host draws its own", async () => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const drawn: string[] = [];
    const custom = mountWorkerView(element, { manifest, worker: { script: "y".repeat(20) }, store: store(), principal: lin, limits: { maxSourceBytes: 10 }, fallback: (_, reason, said) => drawn.push(`${reason}: ${said}`) });
    const none = mountWorkerView(element, { manifest, worker: { script: "y".repeat(20) }, store: store(), principal: lin, limits: { maxSourceBytes: 10 }, fallback: false });
    live.push(custom, none);
    await until(() => drawn.length > 0);
    await wait(10);
    expect(drawn).toEqual(["source: Its code is longer than the 10 bytes a view may be."]);
    expect(none.shadow.childNodes).toHaveLength(0);
  });
});
