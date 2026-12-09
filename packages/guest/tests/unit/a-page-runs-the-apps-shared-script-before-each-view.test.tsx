// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { registerDefaultViews } from "@graview/primitives";
import { createViews, GraviewProvider, type ViewComponent } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { mountWorkerView, type SharedViewCode } from "../../src/host/view.js";
import { registerWorkerView } from "../../src/host/worker-react.js";

/**
 * A PAGE RUNS THE APP'S SHARED SCRIPT BEFORE EACH VIEW (HQ
 * feature:f-views-share-derived-logic). A host hands every worker view of
 * the app the same shared script, and the page makes each view's worker of
 * the runtime, that script, then the view's own — one classic script, so
 * the view runs in the same worker and with the same `graview` global. Held
 * here by the script each worker is made from; that it draws in a real
 * browser is `guest-sandbox --transport=plain`. A new shared script draws
 * every view that runs it anew.
 */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  constructor(readonly url: string) {
    FakeWorker.made.push(this);
  }
  postMessage() {}
  terminate() {}
}
/* What each worker was made from: the text of the blob its URL names. */
const blobs = new Map<string, string>();
let made = 0;
class TextBlob {
  constructor(readonly parts: readonly string[]) {}
}
Object.assign(window, { Worker: FakeWorker, Blob: TextBlob });
Object.assign(window.URL, {
  createObjectURL: (blob: TextBlob) => {
    const url = `blob:https://host.example/${++made}`;
    blobs.set(url, blob.parts.join(""));
    return url;
  },
  revokeObjectURL: () => undefined,
});
const scripts = () => FakeWorker.made.map((worker) => blobs.get(worker.url) ?? "");

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (done: () => boolean, ms = 3_000) => {
  for (const start = performance.now(); !done() && performance.now() - start < ms; ) await wait(10);
};
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never }) as unknown as Store<AnySchema>;
const packages = { name: "packages", title: "The packages", attach: "package", cardinality: "many" } as const;
const offers = { name: "offers", title: "The offers", attach: "offer", cardinality: "many" } as const;

const live: { dispose(): void }[] = [];
afterEach(() => {
  for (const one of live.splice(0)) one.dispose();
  FakeWorker.made = [];
  blobs.clear();
  document.body.replaceChildren();
});

const mount = (options: Partial<Parameters<typeof mountWorkerView>[1]> & Pick<Parameters<typeof mountWorkerView>[1], "manifest" | "worker">) => {
  const element = document.createElement("div");
  document.body.append(element);
  const failures: { reason: string; detail?: string }[] = [];
  const view = mountWorkerView(element, { store: store(), principal: lin, onFailure: (reason, detail) => failures.push({ reason, ...(detail ? { detail } : {}) }), ...options });
  live.push(view);
  return { view, failures };
};

describe("each worker view of the app", () => {
  it("is made of the runtime, the app's shared script, then its own, in that order", async () => {
    const shared: SharedViewCode = { source: "function packagesOf(props) { return props.nodes; } /* SHARED */" };
    mount({ manifest: packages, worker: { source: "graview.render(String(packagesOf(graview.props).length)); /* PACKAGES */" }, shared });
    mount({ manifest: offers, worker: { source: "graview.render('offers'); /* OFFERS */" }, shared });
    await until(() => FakeWorker.made.length === 2);
    const [one, two] = scripts();
    for (const [script, own] of [[one!, "/* PACKAGES */"], [two!, "/* OFFERS */"]] as const) {
      expect(script.indexOf("/* SHARED */")).toBeGreaterThan(0);
      expect(script.indexOf(own)).toBeGreaterThan(script.indexOf("/* SHARED */"));
    }
  });

  it("takes the shared script as a function, asked once however many views run it", async () => {
    let asked = 0;
    const shared = async () => {
      asked += 1;
      return { source: "/* FETCHED */" };
    };
    mount({ manifest: packages, worker: { source: "graview.render('a');" }, shared });
    mount({ manifest: offers, worker: { source: "graview.render('b');" }, shared });
    await until(() => FakeWorker.made.length === 2);
    expect(asked).toBe(1);
    expect(scripts().every((script) => script.includes("/* FETCHED */"))).toBe(true);
  });

  it("is refused, its plain face drawn, where the shared script may not run, and the refusal names the shared script", async () => {
    const { view, failures } = mount({ manifest: packages, worker: { source: "graview.render('a');" }, shared: { source: "// import nothing" } });
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ reason: "source", detail: expect.stringMatching(/^The app's shared view script says import/) });
    expect(FakeWorker.made).toHaveLength(0);
    expect(view.element.getAttribute("data-worker-view-failed")).toBe("source");
  });

  it("is held to its own byte budget, and the shared script to one of its own", async () => {
    const view = "graview.render('a');";
    const big = { source: `/* ${"x".repeat(100)} */` };
    mount({ manifest: packages, worker: { source: view }, shared: big, limits: { maxSourceBytes: view.length } });
    await until(() => FakeWorker.made.length === 1);
    expect(FakeWorker.made).toHaveLength(1);
    const { failures } = mount({ manifest: offers, worker: { source: view }, shared: big, limits: { maxSharedBytes: 50 } });
    await until(() => failures.length > 0);
    expect(failures[0]).toEqual({ reason: "source", detail: "The app's shared view script is longer than the 50 bytes it may be." });
  });

  it("is drawn anew when the app's shared script changes", async () => {
    const graph = store();
    const viewsWith = (source: string) => registerWorkerView(registerDefaultViews(graph.schema, createViews(graph.schema)), { manifest: packages, worker: { source: "graview.render('p');" }, shared: { source } });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const draw = async (source: string) => {
      const views = viewsWith(source);
      const View = views.lookup("package", { cardinality: "many", fidelity: "full" }) as ViewComponent<AnySchema>;
      await act(async () =>
        root.render(
          <GraviewProvider store={graph} principal={lin} views={views} initialView={EMPTY_VIEW}>
            <View nodes={graph.graph.allNodes().filter((node) => node.kind === "package") as never} cardinality="many" fidelity="full" mode="fullscreen" selected={false} />
          </GraviewProvider>,
        ),
      );
    };
    await draw("/* KIDS v1 */");
    await until(() => FakeWorker.made.length === 1);
    expect(scripts()[0]).toContain("/* KIDS v1 */");
    await draw("/* KIDS v2, which knows covers */");
    await until(() => FakeWorker.made.length === 2);
    expect(scripts().at(-1)).toContain("/* KIDS v2, which knows covers */");
    await act(async () => root.unmount());
  });
});
