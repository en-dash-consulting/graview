// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, z, type AnySchema, type Principal, type Store } from "@graview/core";
import { createViews, GraviewProvider, PageOfItsOwn, type ReactViewRegistry, type ViewComponent } from "@graview/react/provider";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerWorkerView } from "../../src/host/worker-react.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";
import { schema, showroom, staff } from "./showroom.js";

/**
 * A CHANGE PUSHES A VIEW ON A PAGE ONCE (HQ feature:f-hq-feels-laggy). A
 * worker view hears the store itself, and the face around it is drawn again
 * for the same change: each drawing handed the view's host a new props
 * object, and the host pushed it everything it reads a second time — on a
 * large app twice a quarter of a second of a phone's main thread for every
 * lease renewed. The face drawn again with the same records pushes nothing
 * more; handed other records, or the same ones another way, it pushes them.
 */
const { defineMutation } = bindSchema(schema);
const repaint = defineMutation("repaint", { title: "Repaint", subject: { kinds: ["car"], arg: "carId" }, input: z.object({ carId: z.string(), label: z.string() }), apply: (ctx, args) => void ctx.patchNode(args.carId, { label: args.label } as never) });
const handOver = defineMutation("hand-over", { title: "Hand over", input: z.object({ enquiryId: z.string() }), apply: () => undefined });

/** A stand-in worker: says it is ready, draws the label of each record it is handed, and answers each push. */
class FakeWorker {
  static made: FakeWorker[] = [];
  static holding = false;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  port: MessagePort | undefined;
  nonce = "";
  pushes: { push: number; labels: string[] }[] = [];
  answers: { ok: boolean; message?: string }[] = [];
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
      if (data.type === "answer" || data.type === "mine-answer") this.answers.push(data);
      if (data.type !== "props") return;
      const labels = (data.props.nodes ?? [data.props.node]).map((node: { label: string }) => node.label);
      this.pushes.push({ push: data.push, labels });
      const paragraph = { id: `p${data.push}`, type: 1, element: "p", attributes: {}, children: [{ id: `t${data.push}`, type: 3, data: labels.join(",") }] };
      const field = { id: "field", type: 1, element: "input", attributes: { name: "words" }, children: [] };
      this.say({ type: "render", records: drawn === 0 ? [[0, "~", paragraph, 0], [0, "~", field, 1]] : [[1, "~", 0], [0, "~", paragraph, 0]] });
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

async function mounted() {
  const store = showroom([repaint, handOver] as never) as unknown as Store<AnySchema>;
  const definition = { manifest, worker: { script: "/* the view */" }, onFailure: vi.fn() };
  const views = registerWorkerView(createViews(schema as never) as unknown as ReactViewRegistry<AnySchema>, definition);
  const principal: Principal = staff;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push({ root, host });
  const draw = async (selected = false) => {
    const View = views.lookup("car" as never, { cardinality: "many", fidelity: "full" }) as ViewComponent<AnySchema> | undefined;
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={principal}>
          <PageOfItsOwn.Provider value="place cars">{View ? <View nodes={store.seenBy(principal).graph.nodesOfKind("car" as never) as never} fidelity="full" cardinality="many" mode="fullscreen" selected={selected} /> : null}</PageOfItsOwn.Provider>
        </GraviewProvider>,
      );
    });
  };
  await draw();
  await act(async () => {
    await vi.waitFor(() => expect(host.querySelector("[data-worker-view-drawn]")).not.toBeNull());
  });
  return { store, draw, worker: () => FakeWorker.made.at(-1)! };
}
const later = (ms = 40) => act(async () => new Promise<void>((done) => setTimeout(done, ms)));

describe("a worker view on a page", () => {
  it("is pushed once for a change, however many times the face around it is drawn again for it", async () => {
    const { store, draw, worker } = await mounted();
    await later();
    const before = worker().pushes.length;
    await act(async () => void store.apply({ name: "repaint", args: { carId: "car:golf", label: "Golf GTI" } }, { author: staff }));
    // The face draws again for the change, with the same records, as a page does.
    await draw();
    await draw();
    await later();
    expect(worker().pushes.length).toBe(before + 1);
    expect(worker().pushes.at(-1)!.labels).toContain("Golf GTI");
  });

  it("is pushed again when the face hands it the same records another way", async () => {
    const { draw, worker } = await mounted();
    await later();
    const before = worker().pushes.length;
    await draw(true);
    await later();
    expect(worker().pushes.length).toBe(before + 1);
  });
});
