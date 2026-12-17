// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { AnySchema, Store } from "@graview/core";
import { createViews, GraviewProvider, PageOfItsOwn, type ReactViewRegistry, type ViewComponent } from "@graview/react/provider";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGuestHost } from "../../src/host/session.js";
import { registerWorkerView } from "../../src/host/worker-react.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello, type HostMessage } from "../../src/protocol.js";
import { schema, showroom, staff } from "./showroom.js";

/**
 * A VIEW A BEAT BEHIND NEVER PUTS BACK WHAT WAS TYPED. A view that keeps a
 * search in its place (`graview.here(q, { replace: true })`) and draws the
 * field from `props.here` hears of each letter a moment after it is typed,
 * and is handed each place a moment after it asked. Typed fast, a drawing
 * made for "the" arrived after "the q" stood in the field and put it back to
 * "the": letters were lost. Two things hold now, neither of them a timer:
 *
 *   · a view is never handed a place older than the one it last asked for.
 *     The host says with each push how many of the view's asks it had heard
 *     (`heres`), and until it has heard them all the view's runtime hands
 *     the view its own latest;
 *   · the runtime says with each drawing how many events it had been told
 *     of (`heard`), and a drawing made before the person's last keystroke in
 *     a field leaves what that field holds.
 *
 * The session's half and the host's are held here; the runtime's in
 * `a-view-is-never-handed-a-place-behind-the-one-it-asked-for`. In a
 * browser, sixty letters as fast as a keyboard sends them:
 * `verify-view-place`.
 */
const base = { view: "cars", edges: [], acts: [] } as unknown as GuestProps;

describe("the session", () => {
  it("says with each push how many places the view has asked to keep, kept or not, and nothing of it to a view that never asked", () => {
    const sent: HostMessage[] = [];
    const session = createGuestHost({ store: showroom() as never, principal: staff, view: "cars", nonce: "n", send: (message) => void sent.push(message), props: () => base, onHere: () => {}, onHereRefused: () => {} });
    const pushes = () => sent.filter((one) => one.type === "props");
    session.push();
    expect(pushes().at(-1)).not.toHaveProperty("heres");
    session.receive({ type: "here", nonce: "n", value: "members" });
    session.receive({ type: "here", nonce: "n", value: "members" });
    session.push();
    expect(pushes().at(-1)).toMatchObject({ heres: 2 });
  });

  it("pushes again once it has refused a place, so a view its runtime handed that place is handed where it stands", () => {
    const sent: HostMessage[] = [];
    const session = createGuestHost({ store: showroom() as never, principal: staff, view: "cars", nonce: "n", send: (message) => void sent.push(message), props: () => base, onHere: () => {}, onHereRefused: () => {} });
    const before = sent.filter((one) => one.type === "props").length;
    session.receive({ type: "here", nonce: "n", value: "—".repeat(200) });
    const after = sent.filter((one) => one.type === "props");
    expect(after).toHaveLength(before + 1);
    expect(after.at(-1)).toMatchObject({ heres: 1 });
  });
});

/** A stand-in worker that draws one field, and then says what the test has it say. */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  port: MessagePort | undefined;
  nonce = "";
  heard: { event: string; value?: string }[] = [];
  constructor() {
    FakeWorker.made.push(this);
    setTimeout(() => !this.terminated && this.onmessage?.({ data: { graview: "guest-ready", protocol: GUEST_PROTOCOL } } as MessageEvent), 0);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    const hello = message as HostHello;
    this.nonce = hello.nonce;
    this.port = transfer[0] as MessagePort;
    let drawn = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === "heartbeat") this.say({ type: "heartbeat", beat: data.beat });
      if (data.type === "dom-event") this.heard.push({ event: data.event, value: data.value });
      if (data.type !== "props") return;
      if (!drawn) this.say({ type: "render", heard: 0, records: [[0, "~", { id: "q", type: 1, element: "input", attributes: { id: "q", "aria-label": "Search" }, children: [] }, 0]] });
      drawn = true;
      this.say({ type: "pushed", push: data.push, ms: 1 });
    };
  }
  /** The view draws the field's value: `heard` is how many events its runtime had been told of, left out by a runtime that does not say. */
  draws(value: string, heard?: number) {
    this.say({ type: "render", records: [[3, "q", "value", value, 2]], ...(heard !== undefined ? { heard } : {}) });
  }
  /** The view draws again, and nothing of the field's value: something beside it moved. */
  drawsBeside(heard: number) {
    this.say({ type: "render", records: [[3, "q", "aria-label", `Search, ${heard} heard`, 2]], heard });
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

describe("a field a person is typing in", () => {
  const manifest: WorkerViewManifest = { name: "cars", title: "The cars", attach: "car", cardinality: "many" };
  const roots: { root: Root; host: HTMLElement }[] = [];
  afterEach(async () => {
    for (const { root, host } of roots.splice(0)) {
      await act(async () => root.unmount());
      host.remove();
    }
    FakeWorker.made = [];
  });
  const later = (ms = 40) => act(async () => new Promise<void>((done) => setTimeout(done, ms)));
  async function mounted(given: { readonly keepsAPlace?: boolean } = {}) {
    const store = showroom() as unknown as Store<AnySchema>;
    const views = registerWorkerView(createViews(schema as never) as unknown as ReactViewRegistry<AnySchema>, { manifest, worker: { script: "/* the view */" } });
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push({ root, host });
    const View = views.lookup("car" as never, { cardinality: "many", fidelity: "full" }) as ViewComponent<AnySchema>;
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={staff}>
          <PageOfItsOwn.Provider value="place cars">
            <View nodes={store.seenBy(staff).graph.nodesOfKind("car" as never) as never} fidelity="full" cardinality="many" mode="fullscreen" selected={false} />
          </PageOfItsOwn.Provider>
        </GraviewProvider>,
      );
    });
    const field = () => (host.querySelector("[data-worker-view]")?.shadowRoot?.querySelector("input") ?? null) as HTMLInputElement | null;
    await act(async () => void (await vi.waitFor(() => expect(field()).not.toBeNull())));
    const worker = FakeWorker.made.at(-1)!;
    /** The person types: the field holds it, and the view is told. */
    const types = async (value: string) => {
      await act(async () => {
        field()!.value = value;
        field()!.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      });
      await later();
    };
    const draws = async (value: string, heard?: number) => {
      await act(async () => worker.draws(value, heard));
      await later();
    };
    /* The rule is a view's that keeps its place: this one has asked to, as a search kept in the address does. */
    if (given.keepsAPlace !== false) {
      await act(async () => worker.say({ type: "here", value: "search", replace: true }));
      await later();
    }
    return { field, worker, types, draws };
  }

  it("keeps what was typed since the view last heard, and takes the view's value once the view has heard it", async () => {
    const { field, worker, types, draws } = await mounted();
    await types("t");
    await types("th");
    await types("the");
    expect(worker.heard.map((one) => one.value)).toEqual(["t", "th", "the"]);
    // Drawn having heard the first letter alone: the field says it, and holds what the person typed.
    await draws("t", 1);
    expect(field()!.getAttribute("value")).toBe("t");
    expect(field()!.value).toBe("the");
    await draws("th", 2);
    expect(field()!.value).toBe("the");
    // Having heard every letter, the view's word stands: its own, changed (cleared after Enter, say), included.
    await draws("the", 3);
    expect(field()!.value).toBe("the");
    await draws("", 3);
    expect(field()!.value).toBe("");
  });

  it("left as typed, takes what the view says once a drawing comes that the view made after hearing it, though the value it says is the one it said before", async () => {
    const { field, worker, types, draws } = await mounted();
    await draws("hello", 0);
    await types("hello");
    // The view clears the field (sent, say), having heard that much; the person typed one letter more meanwhile.
    await types("hellox");
    await draws("", 1);
    expect(field()!.value).toBe("hellox");
    // Drawn again before it has heard the letter: still the person's.
    await act(async () => worker.drawsBeside(1));
    await later();
    expect(field()!.value).toBe("hellox");
    // It has heard the letter now and still says empty: no value is drawn anew, and the field takes its word.
    await act(async () => worker.drawsBeside(2));
    await later();
    expect(field()!.getAttribute("value") ?? "").toBe("");
    expect(field()!.value).toBe("");
  });

  it("in a view that keeps no place, is set as it always was: what the view draws, whenever it drew it", async () => {
    const { field, types, draws } = await mounted({ keepsAPlace: false });
    await types("t");
    await types("th");
    await types("the");
    await draws("t", 1);
    expect(field()!.value).toBe("t");
  });

  it("is set as before by a view that changes it with nothing typed since, and by a runtime that does not say what it heard", async () => {
    const { field, types, draws } = await mounted();
    await draws("from the address", 0);
    expect(field()!.value).toBe("from the address");
    await types("typed");
    // No `heard`: a runtime of another make. What it draws is drawn as it always was.
    await draws("set by the view");
    expect(field()!.value).toBe("set by the view");
  });
});
