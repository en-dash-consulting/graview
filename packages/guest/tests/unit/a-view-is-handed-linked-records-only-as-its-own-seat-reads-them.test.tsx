// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema, type GraviewApp, type LinkedReads, type LinkedRecordAnswer, type LinkedRecords, type LinkedViewer, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { linkedRecordsOver } from "@graview/core/linked";
import { createViews, GraviewProvider, PageOfItsOwn, useGraviewIfAny, type ReactViewRegistry, type ViewComponent } from "@graview/react/provider";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { registerWorkerView, workerHome } from "../../src/host/worker-react.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello } from "../../src/protocol.js";

/**
 * A VIEW IS HANDED LINKED RECORDS ONLY AS ITS OWN SEAT READS THEM (HQ
 * feature:f-linked-records-in-views-follow-ups). A departure in an HR app
 * links the person leaving, a record of an Org app, and a script view of the
 * departure is handed that person as the page's reader says them.
 *
 * - A view kept while its page is left never heard a record it was
 *   handed turn to denied or unread: it stood kept, and was put back with
 *   the person still drawn. Denied, it is let go at once; not read as it is
 *   gone back to, it is drawn anew rather than put back. A far change that
 *   has the record asked again, and read the same, keeps it.
 * - The page's reader is made for one seat. A view drawn for another — a
 *   seat switched before the reader follows it, or a home drawn for a seat
 *   that is not the page's — is never handed that reader's answers.
 */
const org = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash Org",
  roles: ["admin"],
  policy: { grants: [{ roles: ["admin"], mutations: "*" }], sees: [{ roles: ["admin"], kinds: ["person"] }] },
  kinds: { person: { fields: { name: { type: "string", required: true } }, label: "{name}" } },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
} as unknown as GraviewDocument;

const hr = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash HR",
  roles: ["admin", "staff"],
  policy: { grants: [{ roles: ["admin"], mutations: "*" }], sees: [{ roles: ["admin", "staff"], kinds: ["departure"] }] },
  kinds: {
    departure: { fields: { lastDay: { type: "date" } }, edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" } }, label: "{lastDay}" },
  },
  acts: { "add-departure": { title: "Add a departure", creates: "departure" } },
} as unknown as GraviewDocument;

const compiled = (doc: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};

const ADMIN: Principal = { kind: "human", id: "u:nick", roles: ["admin"] };
const STAFF: Principal = { kind: "human", id: "u:guest", roles: ["staff"] };
const NICK = "@nick/en-dash-org/person:person-nick";

/** A stand-in worker: says it is ready, keeps each push's props, draws a line, and answers. */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  port: MessagePort | undefined;
  nonce = "";
  pushes: GuestProps[] = [];
  constructor() {
    FakeWorker.made.push(this);
    setTimeout(() => !this.terminated && this.onmessage?.({ data: { graview: "guest-ready", protocol: GUEST_PROTOCOL } } as MessageEvent), 0);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    this.nonce = (message as HostHello).nonce;
    this.port = transfer[0] as MessagePort;
    let drawn = 0;
    this.port.onmessage = ({ data }) => {
      if (data.type === "heartbeat") this.say({ type: "heartbeat", beat: data.beat });
      if (data.type !== "props") return;
      this.pushes.push(data.props);
      const paragraph = { id: `p${data.push}`, type: 1, element: "p", attributes: {}, children: [{ id: `t${data.push}`, type: 3, data: `push ${data.push}` }] };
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

const roots: { root: Root; host: HTMLElement }[] = [];
afterEach(async () => {
  for (const { root, host } of roots.splice(0)) {
    await act(async () => root.unmount());
    host.remove();
  }
  FakeWorker.made = [];
});

/** The Org app's host: who may open it, and what it answers for a person, each changed as a test goes. */
function orgHost() {
  const orgApp = compiled(org);
  const orgStore = new Store<AnySchema>({
    schema: orgApp.schema,
    mutations: orgApp.mutations ?? [],
    ...(orgApp.policy ? { policy: orgApp.policy } : {}),
    snapshot: { nodes: [{ id: "person-nick", kind: "person", name: "Nick Daniel" }], edges: [] } as never,
  });
  const state = { opens: new Set(["u:nick"]), reachable: true };
  const over = linkedRecordsOver({ "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer: LinkedViewer) => state.opens.has(viewer.id ?? "") } });
  const host: LinkedRecords = { ...over, resolve: async (ref, viewer): Promise<LinkedRecordAnswer> => (state.reachable ? over.resolve(ref, viewer) : null) };
  return { host, state };
}

const departure: WorkerViewManifest = { name: "offboarding", title: "Offboarding", attach: "departure", cardinality: "one", reads: { edges: ["person"] } };

/** The page's reader, as the provider holds it, for a test to forget answers as a host does when a far record changes. */
let reads: LinkedReads | undefined;
function Reads() {
  reads = useGraviewIfAny<AnySchema>()?.linkedReads;
  return null;
}

async function mounted() {
  const hrApp = compiled(hr);
  const store = new Store<AnySchema>({
    schema: hrApp.schema,
    mutations: hrApp.mutations ?? [],
    ...(hrApp.policy ? { policy: hrApp.policy } : {}),
    snapshot: { nodes: [{ id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick" }], edges: [] } as never,
  });
  const { host: linkedRecords, state } = orgHost();
  const views = registerWorkerView(createViews(hrApp.schema as never) as unknown as ReactViewRegistry<AnySchema>, { manifest: departure, worker: { script: "/* the view */" }, onFailure: vi.fn() });
  const at = { page: "departure", principal: ADMIN, home: undefined as ReactNode };
  const element = document.createElement("div");
  document.body.appendChild(element);
  const root = createRoot(element);
  roots.push({ root, host: element });
  const draw = async () => {
    const View = views.lookup("departure" as never, { cardinality: "one", fidelity: "full" }) as ViewComponent<AnySchema>;
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={at.principal} linkedRecords={linkedRecords}>
          <Reads />
          <PageOfItsOwn.Provider value="record d1">
            {at.page === "departure" ? <View node={store.graph.getNode("d1") as never} fidelity="full" cardinality="one" mode="fullscreen" selected={false} /> : <p>Elsewhere</p>}
          </PageOfItsOwn.Provider>
          {at.home}
        </GraviewProvider>,
      );
    });
  };
  await draw();
  const go = async (page: string) => {
    at.page = page;
    await draw();
  };
  return { store, state, at, draw, go, element };
}

const linkedOf = (props: GuestProps | undefined) => props?.linked?.[NICK];
const lastPush = (worker: FakeWorker | undefined) => worker?.pushes.at(-1);
const readable = (worker: FakeWorker | undefined) => (linkedOf(lastPush(worker)) as { label?: string } | undefined)?.label === "Nick Daniel";
/** The first view drawn with the far record in, and its answer to that push heard. */
async function drawnReadable() {
  await act(async () => {
    await vi.waitFor(() => expect(readable(FakeWorker.made[0])).toBe(true));
    // By turns of the loop and not by the clock: a busy machine spends thirty milliseconds without once hearing the answer.
    for (let quiet = 0, heard = -1; quiet < 10; ) {
      await new Promise((done) => setTimeout(done, 3));
      const pushed = FakeWorker.made[0]!.pushes.length;
      quiet = pushed === heard ? quiet + 1 : 0;
      heard = pushed;
    }
  });
}

describe("a view kept while its page is left", () => {
  it("is let go of at once where a linked record it was handed is no longer its seat's to open", async () => {
    const { store, state, go } = await mounted();
    await drawnReadable();
    await go("elsewhere");
    const kept = FakeWorker.made[0]!;
    expect(kept.terminated).toBe(false);
    // The far app stops letting this seat in, and the page asks again, as a host does when it hears so.
    state.opens.clear();
    await act(async () => {
      reads!.forget();
      store.reread();
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(kept.terminated).toBe(true);
    // Gone back to, it is drawn anew, handed only the marker.
    await go("departure");
    await act(async () => void (await vi.waitFor(() => expect(FakeWorker.made.at(-1)!.pushes.length).toBeGreaterThan(0))));
    const now = FakeWorker.made.at(-1)!;
    expect(now).not.toBe(kept);
    expect(linkedOf(lastPush(now))).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true });
    expect(JSON.stringify(now.pushes)).not.toContain("Nick Daniel");
  });

  it("is drawn anew, not put back, where a linked record it was handed is not read as it is gone back to", async () => {
    const { store, state, go } = await mounted();
    await drawnReadable();
    await go("elsewhere");
    const kept = FakeWorker.made[0]!;
    state.reachable = false;
    await act(async () => {
      reads!.forget();
      store.reread();
      await new Promise((done) => setTimeout(done, 20));
    });
    await go("departure");
    expect(kept.terminated).toBe(true);
    await act(async () => void (await vi.waitFor(() => expect(FakeWorker.made.at(-1)!.pushes.length).toBeGreaterThan(0))));
    const now = FakeWorker.made.at(-1)!;
    expect(now).not.toBe(kept);
    expect(linkedOf(lastPush(now))).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", unread: true });
  });

  it("is kept where what it was handed of the far record is still its seat's", async () => {
    const { store, go } = await mounted();
    await drawnReadable();
    await go("elsewhere");
    const kept = FakeWorker.made[0]!;
    await act(async () => {
      reads!.forget();
      store.reread();
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(kept.terminated).toBe(false);
    await go("departure");
    expect(FakeWorker.made).toHaveLength(1);
  });
});

describe("a view drawn for a seat the page's reader was not made for", () => {
  it("is never handed that reader's answers: a home drawn for another seat reads the far record as not read", async () => {
    const { at, draw } = await mounted();
    await drawnReadable();
    // The page reads as Nick, who may open Org; a home is drawn for a staff seat, who may not.
    const Home = workerHome({ manifest: { name: "leaving", title: "Leaving", attach: "home", cardinality: "many", reads: { kinds: ["departure"], edges: ["person"] } }, worker: { script: "/* the home */" } });
    at.home = <HomeFor Home={Home} principal={STAFF} />;
    await draw();
    await act(async () => void (await vi.waitFor(() => expect(FakeWorker.made.length).toBeGreaterThan(1))));
    const home = FakeWorker.made.at(-1)!;
    await act(async () => void (await vi.waitFor(() => expect(home.pushes.length).toBeGreaterThan(0))));
    expect(reads?.viewer).toMatchObject({ id: "u:nick" });
    expect(linkedOf(lastPush(home))).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", unread: true });
    expect(JSON.stringify(home.pushes)).not.toContain("Nick Daniel");
  });

  it("is never handed the seat before's answers as the seat switches", async () => {
    const { at, draw } = await mounted();
    await drawnReadable();
    const before = FakeWorker.made.length;
    at.principal = STAFF;
    await draw();
    await act(async () => void (await vi.waitFor(() => expect(FakeWorker.made.slice(before).some((one) => one.pushes.length > 0)).toBe(true))));
    await act(async () => new Promise((done) => setTimeout(done, 20)));
    const after = FakeWorker.made.slice(before);
    expect(after.flatMap((one) => one.pushes).length).toBeGreaterThan(0);
    expect(JSON.stringify(after.map((one) => one.pushes))).not.toContain("Nick Daniel");
    expect(linkedOf(lastPush(after.at(-1)))).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true });
  });
});

/** A home drawn as a face hands it: the store the provider holds, for the seat it names. */
function HomeFor({ Home, principal }: { Home: ReturnType<typeof workerHome>; principal: Principal }) {
  const graview = useGraviewIfAny<AnySchema>();
  return graview ? <Home context={{ store: graview.store, principal }} /> : null;
}
