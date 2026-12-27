// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Brand, type GraviewApp, type Principal } from "@graview/core";
import { createViews, GraviewProvider, type ReactViewRegistry, type ViewComponent } from "@graview/react/provider";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { mountGuestView } from "../../src/host/frame.js";
import { registerFrameView } from "../../src/host/react.js";
import { createGuestLogo, descriptionOf, themeWithBrand, type GuestBrand } from "../../src/host/theme.js";
import { mountWorkerView } from "../../src/host/view.js";
import { registerWorkerView } from "../../src/host/worker-react.js";
import { GUEST_PROTOCOL, type GuestProps, type GuestTheme, type HostHello, type HostMessage } from "../../src/protocol.js";
import { bethan, showroom } from "./showroom.js";

/**
 * A VIEW IS HANDED WHAT THE APP IS, IN A LINE (Graview HQ
 * feature:f-views-handed-app-description). A view was handed the app's name
 * and logo, and nothing that said what the app is for, so a home drawn by a
 * view had a name and no line under it. `props.theme.description` is now
 * the brand's own line where the app has one — kept off the built-in home
 * or not — else who the app is for (`purpose.for`), for a worker view, a
 * frame and a headless run (`graview view check`) alike, and left out
 * where the app has neither.
 */

const LOOK: GuestTheme = { scheme: "light", accent: "#000", ground: "#fff", panel: "#fff", ink: "#000", inkMuted: "#444", edge: "#ccc", fontBody: "a", fontDisplay: "b", fontMono: "c", radius: "4px" };
const theme = (brand: GuestBrand | undefined) => themeWithBrand(() => LOOK, () => brand, createGuestLogo(window, () => {}, "data"));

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

const moment = defineNode("moment", { fields: z.object({ name: z.string() }), plural: "Moments" });
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };

afterEach(() => {
  FakeWorker.made = [];
  document.body.replaceChildren();
});

describe("what the app is, in a line", () => {
  it("is the brand's own line, else who the app is for, and none where the app has neither", () => {
    expect(descriptionOf({ subtitle: "Weddings, planned together", purpose: "Two people planning a wedding" })).toBe("Weddings, planned together");
    expect(descriptionOf({ purpose: "Two people planning a wedding" })).toBe("Two people planning a wedding");
    expect(descriptionOf({ subtitle: "   ", purpose: "Two people planning a wedding" })).toBe("Two people planning a wedding");
    expect(descriptionOf({ name: "Wedding" })).toBeUndefined();
    expect(descriptionOf(undefined)).toBeUndefined();
  });

  it("reaches the theme a worker view and a frame are pushed, a brand that keeps its line off the home included", () => {
    expect(theme({ name: "Wedding", subtitle: "Weddings, planned together", subtitleDrawn: false } as GuestBrand).description).toBe("Weddings, planned together");
    expect(theme({ name: "Wedding", purpose: "Two people planning a wedding" }).description).toBe("Two people planning a wedding");
    expect(theme({ name: "Wedding" })).not.toHaveProperty("description");
    expect(theme(undefined)).not.toHaveProperty("description");
  });
});

describe("a frame's theme", () => {
  it("carries the brand's line", async () => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const frame = mountGuestView(element, { url: "https://cards.example/card.html", view: "card", store: showroom(), principal: bethan, input: () => ({ node: { id: "car:golf" } }), brand: () => ({ name: "Showroom", subtitle: "Cars we sell" }) as GuestBrand });
    const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
    window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
    const [, , [port]] = posted.mock.calls[0]! as unknown as [HostHello, string, MessagePort[]];
    const themes: GuestTheme[] = [];
    port!.onmessage = (event) => {
      const message = event.data as HostMessage;
      if (message.type === "props") themes.push((message.props as GuestProps).theme!);
    };
    await vi.waitFor(() => expect(themes).toHaveLength(1));
    expect(themes[0]!.description).toBe("Cars we sell");
    port!.close();
    frame.dispose();
  });

  it("carries the app's purpose where the brand has no line, drawn by the page's own provider", async () => {
    const app = defineApp({ name: "moments", schema: createSchema([moment]), purpose: { for: "A family keeping its moments" } }) as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: [] });
    const views = registerFrameView(createViews(app.schema as never) as unknown as ReactViewRegistry<AnySchema>, { url: "https://cards.example/home.html", manifest: { name: "front", attach: "moment", cardinality: "many" } });
    const View = views.lookup("moment" as never, { cardinality: "many", fidelity: "full" }) as ViewComponent<AnySchema>;
    const element = document.createElement("div");
    document.body.appendChild(element);
    const root = createRoot(element);
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={owner} app={app} brand={{ name: "Moments" } as Brand}>
          <View nodes={[]} fidelity="full" cardinality="many" mode="fullscreen" selected={false} />
        </GraviewProvider>,
      );
    });
    let frame: HTMLIFrameElement | null = null;
    await act(async () => void (await vi.waitFor(() => expect((frame = element.querySelector<HTMLIFrameElement>('iframe[data-guest-view="front"]'))).not.toBeNull())));
    const posted = vi.spyOn(frame!.contentWindow!, "postMessage");
    window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame!.contentWindow }));
    await act(async () => void (await vi.waitFor(() => expect(posted).toHaveBeenCalled())));
    const [, , [port]] = posted.mock.calls[0]! as unknown as [HostHello, string, MessagePort[]];
    const heard: HostMessage[] = [];
    port!.onmessage = (event) => heard.push(event.data as HostMessage);
    await act(async () => void (await vi.waitFor(() => expect(heard.some((one) => one.type === "props")).toBe(true))));
    const props = (heard.find((one) => one.type === "props") as { props: GuestProps }).props;
    expect(props.theme?.description).toBe("A family keeping its moments");
    expect(props.theme?.name).toBe("Moments");
    port!.close();
    await act(async () => root.unmount());
  });
});

describe("a worker view's theme", () => {
  it("carries the brand's line", async () => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const view = mountWorkerView(element, { manifest: { name: "home", title: "Home", attach: "home", cardinality: "many" }, worker: { script: "/* the view */" }, store: new Store<AnySchema>({ schema: createSchema([moment]) as AnySchema, mutations: [] }), principal: owner, brand: () => ({ name: "Moments", subtitle: "What we did this year" }) as GuestBrand });
    const worker = FakeWorker.made.at(-1)!;
    worker.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
    const hello = worker.posted[0]!.message as HostHello;
    const port = worker.posted[0]!.transfer[0] as MessagePort;
    const pushed: GuestProps[] = [];
    port.onmessage = (event) => {
      const data = event.data as { type?: string; beat?: number; props?: GuestProps };
      if (data.type === "heartbeat") port.postMessage({ type: "heartbeat", nonce: hello.nonce, beat: data.beat });
      if (data.type === "props" && data.props) pushed.push(data.props);
    };
    await vi.waitFor(() => expect(pushed.length).toBeGreaterThan(0));
    expect(pushed.at(-1)!.theme?.description).toBe("What we did this year");
    port.close();
    view.dispose();
  });
});

describe("a worker view drawn by the page's own provider", () => {
  it("carries the app's purpose where the brand has no line", async () => {
    const app = defineApp({ name: "moments", schema: createSchema([moment]), purpose: { for: "A family keeping its moments" } }) as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: [] });
    const views = registerWorkerView(createViews(app.schema as never) as unknown as ReactViewRegistry<AnySchema>, { manifest: { name: "front", attach: "moment", cardinality: "many" }, worker: { source: "/* the view */" } });
    const View = views.lookup("moment" as never, { cardinality: "many", fidelity: "full" }) as ViewComponent<AnySchema>;
    const element = document.createElement("div");
    document.body.appendChild(element);
    const root = createRoot(element);
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={owner} app={app} brand={{ name: "Moments" } as Brand}>
          <View nodes={[]} fidelity="full" cardinality="many" mode="fullscreen" selected={false} />
        </GraviewProvider>,
      );
    });
    await act(async () => void (await vi.waitFor(() => expect(FakeWorker.made.length).toBeGreaterThan(0))));
    const worker = FakeWorker.made.at(-1)!;
    worker.say({ graview: "guest-ready", protocol: GUEST_PROTOCOL });
    const hello = worker.posted[0]!.message as HostHello;
    const port = worker.posted[0]!.transfer[0] as MessagePort;
    const pushed: GuestProps[] = [];
    port.onmessage = (event) => {
      const data = event.data as { type?: string; beat?: number; props?: GuestProps };
      if (data.type === "heartbeat") port.postMessage({ type: "heartbeat", nonce: hello.nonce, beat: data.beat });
      if (data.type === "props" && data.props) pushed.push(data.props);
    };
    await act(async () => void (await vi.waitFor(() => expect(pushed.length).toBeGreaterThan(0))));
    expect(pushed.at(-1)!.theme?.description).toBe("A family keeping its moments");
    port.close();
    await act(async () => root.unmount());
  });
});

describe("a view run headless, as graview view check runs it", () => {
  const SOURCE = "graview.onProps((props) => graview.render(graview.html`<p>${props.theme.description || 'none'}</p>`));";
  const run = async (app: GraviewApp<AnySchema>) => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: [] });
    const result = await runWorkerViewHeadless({ store, app, principal: owner, manifest: { name: "home", attach: "home", cardinality: "many" }, source: SOURCE, run: nodeIsolate() });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    return result;
  };

  it("hands the brand's line, else the app's purpose, and none where it has neither", async () => {
    const lined = await run(defineApp({ name: "moments", schema: createSchema([moment]), brand: { name: "Moments", subtitle: "What we did this year", subtitleDrawn: false } as Brand, purpose: { for: "A family" } }) as GraviewApp<AnySchema>);
    expect(lined.props.theme?.description).toBe("What we did this year");
    expect(JSON.stringify(lined.transcript.renders)).toContain("What we did this year");
    const purposed = await run(defineApp({ name: "moments", schema: createSchema([moment]), purpose: { for: "A family keeping its moments" } }) as GraviewApp<AnySchema>);
    expect(purposed.props.theme?.description).toBe("A family keeping its moments");
    const neither = await run(defineApp({ name: "moments", schema: createSchema([moment]) }) as GraviewApp<AnySchema>);
    expect(neither.props.theme).not.toHaveProperty("description");
  });
});
