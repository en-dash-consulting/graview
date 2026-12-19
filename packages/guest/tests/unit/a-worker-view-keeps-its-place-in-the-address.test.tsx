// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { AnySchema, Principal, Store } from "@graview/core";
import { createViews, GraviewProvider, PageOfItsOwn, ViewHereContext, type ReactViewRegistry, type ViewComponent, type ViewHere } from "@graview/react/provider";
import { act, useContext } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGuestHost } from "../../src/host/session.js";
import { registerWorkerView, workerView } from "../../src/host/worker-react.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { HERE_MOST_BYTES, hereRefusal } from "../../src/host/views.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello } from "../../src/protocol.js";
import { createViewRuntime } from "../../src/worker/view-global.js";
import { schema, showroom, staff } from "./showroom.js";

/**
 * A WORKER VIEW KEEPS ITS PLACE IN THE ADDRESS. A view that keeps which tab
 * shows, which record's detail is open or what was searched in variables of
 * its own never reached the address, so Back skipped all of it and left the
 * app. Now it writes a short string it owns (`graview.here(value)`, a new
 * entry, or `{ replace: true }` in place) and reads it back on every push
 * (`props.here`): on first load, after Back and Forward, and after its own
 * write. The host keeps the string and nothing else, held to
 * `HERE_MOST_BYTES`. Only the view drawn as its page's own reads and writes
 * the face's address; any other drawing keeps it for as long as it is drawn.
 * On the routed face, through Back and a reload:
 * `a-views-place-comes-back-with-back-and-a-reload`; in a browser:
 * `verify-view-place`.
 */

/** A stand-in worker: says it is ready, draws the place it is handed, and says what the test has it say. */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  port: MessagePort | undefined;
  nonce = "";
  heres: (string | undefined)[] = [];
  notices: string[] = [];
  constructor() {
    FakeWorker.made.push(this);
    setTimeout(() => !this.terminated && this.onmessage?.({ data: { graview: "guest-ready", protocol: GUEST_PROTOCOL } } as MessageEvent), 0);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    const hello = message as HostHello;
    this.nonce = hello.nonce;
    this.port = transfer[0] as MessagePort;
    let drawn = 0;
    this.port.onmessage = ({ data }) => {
      if (data.type === "heartbeat") this.say({ type: "heartbeat", beat: data.beat });
      if (data.type === "notice") this.notices.push(data.text);
      if (data.type !== "props") return;
      this.heres.push(data.props.here);
      const paragraph = { id: `p${data.push}`, type: 1, element: "p", attributes: {}, children: [{ id: `t${data.push}`, type: 3, data: `at ${data.props.here ?? "nowhere"}` }] };
      this.say({ type: "render", records: drawn === 0 ? [[0, "~", paragraph, 0]] : [[1, "~", 0], [0, "~", paragraph, 0]] });
      drawn += 1;
      this.say({ type: "pushed", push: data.push, ms: 1 });
    };
  }
  say(message: object) {
    this.port?.postMessage({ nonce: this.nonce, ...message });
  }
  terminate() {
    this.terminated = true;
    this.port?.close();
  }
}
Object.assign(window, { Worker: FakeWorker });
Object.assign(window.URL, { createObjectURL: () => "blob:https://host.example/1", revokeObjectURL: () => undefined });

const manifest: WorkerViewManifest = { name: "cars", title: "The cars", attach: "car", cardinality: "many" };
const roots: { root: Root; host: HTMLElement }[] = [];
afterEach(async () => {
  for (const { root, host } of roots.splice(0)) {
    await act(async () => root.unmount());
    host.remove();
  }
  FakeWorker.made = [];
});
const later = (ms = 30) => act(async () => new Promise<void>((done) => setTimeout(done, ms)));

/** The view drawn under a face that keeps a place (`face`, or none), as a page of its own or not. */
async function mounted(given: { readonly face?: boolean; readonly aPage?: boolean; readonly at?: string } = {}) {
  const store = showroom() as unknown as Store<AnySchema>;
  const problems: [string, unknown][] = [];
  const definition = { manifest, worker: { script: "/* the view */" }, onFailure: vi.fn(), onProblem: (said: string, problem: unknown) => void problems.push([said, problem]) };
  const views = registerWorkerView(createViews(schema as never) as unknown as ReactViewRegistry<AnySchema>, definition);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push({ root, host });
  const principal: Principal = staff;
  const wrote: [string | undefined, "push" | "replace"][] = [];
  const state = { value: given.at as string | undefined, page: "cars" };
  const draw = async () => {
    const View = views.lookup("car" as never, { cardinality: "many", fidelity: "full" }) as ViewComponent<AnySchema>;
    /* The face's address, as a router would hold it: written, it draws again with what it holds. */
    const face: ViewHere = { value: state.value, set: (value, how) => (wrote.push([value, how]), (state.value = value), void draw()) };
    const page = (
      <PageOfItsOwn.Provider value={given.aPage === false ? null : "place cars"}>
        {state.page === "cars" ? <View nodes={store.seenBy(principal).graph.nodesOfKind("car" as never) as never} fidelity="full" cardinality="many" mode="fullscreen" selected={false} /> : <p>Elsewhere</p>}
      </PageOfItsOwn.Provider>
    );
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={principal}>
          {given.face === false ? page : <ViewHereContext.Provider value={face}>{page}</ViewHereContext.Provider>}
        </GraviewProvider>,
      );
    });
  };
  await draw();
  await act(async () => {
    await vi.waitFor(() => expect(host.querySelector("[data-worker-view-drawn]")).not.toBeNull());
  });
  const worker = () => FakeWorker.made.at(-1)!;
  /* What it drew, once it has drawn it: the host draws a push a frame or so after the view answers. */
  const words = (said: string) => act(async () => void (await vi.waitFor(() => expect(host.querySelector("[data-worker-view]")?.shadowRoot?.querySelector("p")?.textContent).toBe(said))));
  const go = async (page: string, value?: { readonly here: string | undefined }) => {
    state.page = page;
    if (value) state.value = value.here;
    await draw();
  };
  /* A person presses something the view drew: what allows it one new entry. */
  const press = () => act(async () => void host.querySelector("[data-worker-view]")?.shadowRoot?.querySelector("p")?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true })));
  return { worker, wrote, words, state, draw, go, problems, press };
}

describe("a worker view's runtime", () => {
  it("asks for its place: a new entry, in place, or none", () => {
    const sent: { type: string; [key: string]: unknown }[] = [];
    const { view } = createViewRuntime({
      send: (request) => sent.push(request as never),
      act: () => Promise.resolve({ type: "answer", id: 1, ok: true, intent: "" }),
      navigate: () => {},
      microtask: (task) => queueMicrotask(task),
      now: () => 0,
      threw: (error) => {
        throw error;
      },
      warn: () => {},
      hardening: () => ({ removed: [], stuck: [], sealed: false }),
    });
    view.here("members");
    view.here("members q=ab", { replace: true });
    view.here(null);
    expect(sent.filter((one) => one.type === "here")).toEqual([
      { type: "here", value: "members" },
      { type: "here", value: "members q=ab", replace: true },
      { type: "here", value: null },
    ]);
  });
});

describe("a view's place", () => {
  it("is a string of at most HERE_MOST_BYTES as UTF-8, or null, and anything else is refused in a sentence", () => {
    expect(HERE_MOST_BYTES).toBe(512);
    expect(hereRefusal("members")).toBeUndefined();
    expect(hereRefusal("")).toBeUndefined();
    expect(hereRefusal(null)).toBeUndefined();
    expect(hereRefusal("a".repeat(512))).toBeUndefined();
    expect(hereRefusal("a".repeat(513))).toMatch(/at most 512 bytes/);
    // Counted as it is written: 200 three-byte letters are 600 bytes.
    expect(hereRefusal("—".repeat(200))).toMatch(/at most 512 bytes/);
    for (const value of [undefined, 7, true, { tab: "members" }, ["members"]]) expect(hereRefusal(value)).toMatch(/a string or null/);
    // Never quotes what it was handed.
    expect(hereRefusal("secret".repeat(100))).not.toContain("secret");
    // Half a character comes back from no address as it went in: a pair is kept, a half is not.
    expect(hereRefusal("tab \u{1F600}")).toBeUndefined();
    expect(hereRefusal("tab \ud83d")).toMatch(/half of one/);
    expect(hereRefusal("\ude00 tab")).toMatch(/half of one/);
  });
});

describe("the session", () => {
  const made = (more: Partial<Parameters<typeof createGuestHost>[0]> = {}) => {
    const asked: [string | undefined, "push" | "replace"][] = [];
    const refused: string[] = [];
    const session = createGuestHost({ store: showroom() as never, principal: staff, view: "cars", nonce: "n", send: () => {}, props: () => ({ view: "cars", edges: [], acts: [] }) as GuestProps, onHere: (value, how) => asked.push([value, how]), onHereRefused: (said) => refused.push(said), ...more });
    return { session, asked, refused };
  };

  it("hands on the place a view asks to keep, a new entry unless it says in place, and none for null or nothing", () => {
    const { session, asked, refused } = made();
    session.receive({ type: "here", nonce: "n", value: "members" });
    session.receive({ type: "here", nonce: "n", value: "members q=ab", replace: true });
    session.receive({ type: "here", nonce: "n", value: null });
    session.receive({ type: "here", nonce: "n", value: "", replace: true });
    // Only `true` writes in place: anything else is a new entry.
    session.receive({ type: "here", nonce: "n", value: "detail", replace: "yes" });
    expect(asked).toEqual([
      ["members", "push"],
      ["members q=ab", "replace"],
      [undefined, "push"],
      [undefined, "replace"],
      ["detail", "push"],
    ]);
    expect(refused).toEqual([]);
  });

  it("refuses a place that is no string or longer than it may be, saying why, and drops one from another frame", () => {
    const { session, asked, refused } = made();
    session.receive({ type: "here", nonce: "n", value: 7 });
    session.receive({ type: "here", nonce: "n", value: "a".repeat(HERE_MOST_BYTES + 1) });
    session.receive({ type: "here", nonce: "n" });
    session.receive({ type: "here", nonce: "other", value: "members" });
    expect(asked).toEqual([]);
    expect(refused).toHaveLength(3);
    expect(refused[1]).toMatch(/at most 512 bytes/);
    expect(session.stats.refused).toBe(3);
  });

  it("keeps nothing for a view off its page, nor for a host that keeps no place (a frame's)", () => {
    const { session, asked } = made();
    session.rest({ push: false, moved: () => true });
    session.receive({ type: "here", nonce: "n", value: "members" });
    expect(asked).toEqual([]);
    const frames = createGuestHost({ store: showroom() as never, principal: staff, view: "cars", nonce: "n", send: () => {}, props: () => ({ view: "cars", edges: [], acts: [] }) as GuestProps });
    const before = frames.stats.dropped;
    frames.receive({ type: "here", nonce: "n", value: "members" });
    expect(frames.stats.dropped).toBe(before + 1);
  });
});

describe("a worker view drawn as its page's own, on a face that keeps its place", () => {
  it("is handed the place the address holds on its first push", async () => {
    const { worker, words } = await mounted({ at: "members" });
    expect(worker().heres[0]).toBe("members");
    await words("at members");
  });

  it("is handed none where the address holds none", async () => {
    const { worker, wrote } = await mounted();
    expect(worker().heres).toEqual([undefined]);
    // A view that never asks writes nothing.
    expect(wrote).toEqual([]);
  });

  it("writes its place through the face, a new entry or in place, and is pushed what the address then holds", async () => {
    const { worker, wrote, words, press } = await mounted();
    await press();
    worker().say({ type: "here", value: "members" });
    await later();
    expect(wrote).toEqual([["~members", "push"]]);
    expect(worker().heres.at(-1)).toBe("members");
    await words("at members");
    worker().say({ type: "here", value: "members q=ab", replace: true });
    await later();
    expect(wrote.at(-1)).toEqual(["~members q=ab", "replace"]);
    expect(worker().heres.at(-1)).toBe("members q=ab");
    await press();
    worker().say({ type: "here", value: null });
    await later();
    expect(wrote.at(-1)).toEqual([undefined, "push"]);
    expect(worker().heres.at(-1)).toBeUndefined();
    expect(FakeWorker.made).toHaveLength(1);
  });

  it("is given a new entry only after something a person did in it, and one press is one entry: asked for with nothing done since the last, its place is written in place", async () => {
    const { worker, wrote, press } = await mounted();
    // On a timer, with nobody pressing anything: kept, and no entry made.
    for (const value of ["one", "two", "three"]) worker().say({ type: "here", value });
    await later();
    expect(wrote).toEqual([["~one", "replace"], ["~two", "replace"], ["~three", "replace"]]);
    expect(worker().heres.at(-1)).toBe("three");
    // One press, one entry: the second asked for after it is in place.
    await press();
    worker().say({ type: "here", value: "members" });
    worker().say({ type: "here", value: "fees" });
    await later();
    expect(wrote.slice(3)).toEqual([["~members", "push"], ["~fees", "replace"]]);
    // In place spends none of it.
    await press();
    worker().say({ type: "here", value: "fees q=a", replace: true });
    worker().say({ type: "here", value: "open" });
    await later();
    expect(wrote.slice(5)).toEqual([["~fees q=a", "replace"], ["~open", "push"]]);
    // A person's presses are not saved up, to be spent on entries later: twelve presses and then twelve asks are one entry.
    for (let pressed = 0; pressed < 12; pressed += 1) await press();
    for (let asked = 0; asked < 12; asked += 1) worker().say({ type: "here", value: `t${asked}` });
    await later();
    expect(wrote.slice(7).filter(([, how]) => how === "push")).toHaveLength(1);
  });

  it("is pushed again as the address moves under it: Back, Forward, a link", async () => {
    const { worker, state, draw, wrote } = await mounted({ at: "members" });
    const pushes = worker().heres.length;
    state.value = "detail:car:golf";
    await draw();
    await later();
    expect(worker().heres.length).toBeGreaterThan(pushes);
    expect(worker().heres.at(-1)).toBe("detail:car:golf");
    state.value = undefined;
    await draw();
    await later();
    expect(worker().heres.at(-1)).toBeUndefined();
    // The address moving is no write of the view's.
    expect(wrote).toEqual([]);
  });

  it("is handed none of an address's string that is longer than a place may be", async () => {
    const { worker } = await mounted({ at: "a".repeat(HERE_MOST_BYTES + 1) });
    expect(worker().heres[0]).toBeUndefined();
  });

  it("is told why, and its host too, where what it asked to keep is refused", async () => {
    const { worker, wrote, problems } = await mounted();
    worker().say({ type: "here", value: { tab: "members" } });
    await later();
    expect(wrote).toEqual([]);
    expect(worker().notices).toEqual([expect.stringMatching(/a string or null/)]);
    expect(problems).toEqual([[expect.stringMatching(/a string or null/), { code: "place-not-kept" }]]);
  });

  it("left and gone back to, stands where the address says now, from the same worker", async () => {
    const { worker, go, words } = await mounted({ at: "members" });
    await go("elsewhere");
    await go("cars", { here: "detail:car:golf" });
    await later();
    expect(FakeWorker.made).toHaveLength(1);
    expect(worker().heres.at(-1)).toBe("detail:car:golf");
    await words("at detail:car:golf");
  });
});

describe("a worker view drawn anywhere else", () => {
  it("beside the page's own view, is lent none of the page's address: one word in it, one view's place", async () => {
    const store = showroom() as unknown as Store<AnySchema>;
    const beside: { here: ViewHere | null | undefined } = { here: undefined };
    const Beside: ViewComponent<AnySchema> = () => {
      beside.here = useContext(ViewHereContext);
      return <p>The record's own fields</p>;
    };
    const View = workerView({ manifest, worker: { script: "/* the view */" } }, { beside: Beside });
    const views = createViews(schema as never) as unknown as ReactViewRegistry<AnySchema>;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push({ root, host });
    const face: ViewHere = { value: "members", set: () => undefined };
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={staff}>
          <ViewHereContext.Provider value={face}>
            <PageOfItsOwn.Provider value="place cars">
              <View nodes={store.seenBy(staff).graph.nodesOfKind("car" as never) as never} fidelity="full" cardinality="many" mode="fullscreen" selected={false} />
            </PageOfItsOwn.Provider>
          </ViewHereContext.Provider>
        </GraviewProvider>,
      );
    });
    await act(async () => void (await vi.waitFor(() => expect(host.querySelector("[data-worker-view-drawn]")).not.toBeNull())));
    expect(FakeWorker.made.at(-1)!.heres[0]).toBe("members");
    expect(beside.here).toBeNull();
  });


  it("as a card or a preview, neither reads nor writes the page's address, and keeps its place for as long as it is drawn", async () => {
    const { worker, wrote, words } = await mounted({ aPage: false, at: "the-pages-own" });
    expect(worker().heres).toEqual([undefined]);
    worker().say({ type: "here", value: "members" });
    await later();
    expect(wrote).toEqual([]);
    expect(worker().heres.at(-1)).toBe("members");
    await words("at members");
    worker().say({ type: "here", value: null, replace: true });
    await later();
    expect(worker().heres.at(-1)).toBeUndefined();
  });

  it("on a face with no address for it, keeps its place for as long as it is drawn", async () => {
    const { worker, words } = await mounted({ face: false });
    expect(worker().heres).toEqual([undefined]);
    worker().say({ type: "here", value: "members" });
    await later();
    expect(worker().heres.at(-1)).toBe("members");
    await words("at members");
    const pushes = worker().heres.length;
    // Asked for where it stands already: nothing moved, nothing pushed.
    worker().say({ type: "here", value: "members" });
    await later();
    expect(worker().heres).toHaveLength(pushes);
  });
});
