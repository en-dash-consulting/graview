// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { linkedReads, readLinkedThrough, Store, type AnySchema, type GraviewApp, type LinkedViewer, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { linkedRecordsOver } from "@graview/core/linked";
import { createViews, GraviewProvider, type ReactViewRegistry, type ViewComponent } from "@graview/react/provider";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openGuest } from "../../src/channel.js";
import { computedOn } from "../../src/host/computed.js";
import { mountGuestView } from "../../src/host/frame.js";
import { linkedHanded } from "../../src/host/linked-handed.js";
import { checkFrameView } from "../../src/host/manifest.js";
import { registerFrameView } from "../../src/host/react.js";
import { createGuestHost } from "../../src/host/session.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello, type HostMessage } from "../../src/protocol.js";

/**
 * A FRAME VIEW READS A RECORD OF ANOTHER APP, AS ITS SEAT (HQ
 * feature:f-frame-views-get-linked-reader). A departure in an HR app links
 * the person leaving, a record of an Org app. A script view of the
 * departure was handed that person as the page's reader says them, but a
 * frame view never was: `mountGuestView` took no reader and
 * `registerFrameView` passed none, so the frame read every far record as
 * not read. Now the frame is handed the page's reader for its own seat, as
 * a worker view is: the far record as its app tells the viewer, the
 * no-access marker where they may not open that app, and computed values
 * that walk the link through it.
 */
const org = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash Org",
  roles: ["admin", "manager"],
  policy: {
    grants: [{ roles: ["admin"], mutations: "*" }],
    sees: [
      { roles: ["admin"], kinds: ["person", "component"] },
      { roles: ["manager"], kinds: ["person", "component"], hide: ["salary"] },
    ],
  },
  kinds: {
    person: { fields: { name: { type: "string", required: true }, salary: { type: "number" } }, label: "{name}" },
    component: { fields: { name: { type: "string", required: true } }, edges: { owner: { to: ["person"], cardinality: "one" } }, label: "{name}" },
  },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
} as unknown as GraviewDocument;

const hr = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash HR",
  roles: ["admin", "manager", "staff"],
  policy: { grants: [{ roles: ["admin"], mutations: "*" }], sees: [{ roles: ["admin", "manager", "staff"], kinds: ["departure"] }] },
  kinds: {
    departure: {
      fields: { lastDay: { type: "date" } },
      edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" }, interviewer: { to: ["@nick/en-dash-org/person"], cardinality: "one" } },
      computed: { who: "person.name", ranBy: "interviewer.name", owns: "count(in(person, 'owner'))" },
      label: "{lastDay}",
    },
  },
  acts: { "add-departure": { title: "Add a departure", creates: "departure" } },
} as unknown as GraviewDocument;

const compiled = (doc: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};

const ADMIN: Principal = { kind: "human", id: "u:nick", roles: ["admin"] };
const MANAGER: Principal = { kind: "human", id: "u:ana", roles: ["manager"] };
const OUTSIDER: Principal = { kind: "human", id: "u:guest", roles: ["staff"] };
const NICK = "@nick/en-dash-org/person:person-nick";
const ANA = "@nick/en-dash-org/person:person-ana";
const reads = { edges: ["person", "interviewer"] };

function apps() {
  const orgApp = compiled(org);
  const orgStore = new Store<AnySchema>({
    schema: orgApp.schema,
    mutations: orgApp.mutations ?? [],
    ...(orgApp.policy ? { policy: orgApp.policy } : {}),
    snapshot: {
      nodes: [
        { id: "person-nick", kind: "person", name: "Nick Daniel", salary: 1 },
        { id: "person-ana", kind: "person", name: "Ana Ruiz", salary: 2 },
        { id: "c-billing", kind: "component", name: "Billing" },
      ],
      edges: [{ id: "e1", kind: "owner", from: "c-billing", to: "person-nick" }],
    } as never,
  });
  const hrApp = compiled(hr);
  const hrStore = new Store<AnySchema>({
    schema: hrApp.schema,
    mutations: hrApp.mutations ?? [],
    ...(hrApp.policy ? { policy: hrApp.policy } : {}),
    snapshot: { nodes: [{ id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick", interviewer: "person:person-ana" }], edges: [] } as never,
  });
  // Only a seat with a role in Org may open it: the staff seat may not.
  const host = linkedRecordsOver({ "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer: LinkedViewer) => (viewer.roles ?? []).some((role) => role === "admin" || role === "manager"), href: (ref) => `/people/${ref.id}` } });
  return { hrApp, hrStore, host };
}

/** The viewer's reader with every answer a view of d1 asks for in: the two people, and the walk from the person leaving. */
async function readerFor(viewer: Principal) {
  const { hrStore, host } = apps();
  const read = linkedReads(host, viewer);
  const person = { address: "@nick/en-dash-org", kind: "person", id: "person-nick" };
  await Promise.all([read.ask(person), read.ask({ ...person, id: "person-ana" }), read.askWalk({ from: person, direction: "in", relation: "owner" })]);
  return { hrStore, reader: read.read };
}

/** What a frame's host pushes first, over d1. */
function pushed(store: Store<AnySchema>, principal: Principal, options: Partial<Parameters<typeof createGuestHost>[0]> = {}): GuestProps {
  const said: HostMessage[] = [];
  const host = createGuestHost({ store, principal, view: "offboarding", nonce: "n", send: (message) => said.push(message), input: () => ({ node: { id: "d1" } }), reads, handLinked: linkedHanded, ...options });
  host.push();
  host.dispose();
  return (said[0] as { props: GuestProps }).props;
}

describe("a frame view's manifest reads a relation to another app", () => {
  it("as a script view's does: nothing is said of it, and an edge the app lacks is still refused", () => {
    const { hrStore } = apps();
    expect(checkFrameView({ name: "offboarding", attach: "departure", cardinality: "one", reads: { edges: ["person"] } }, hrStore)).toEqual([]);
    expect(checkFrameView({ name: "offboarding", attach: "departure", cardinality: "one", reads: { edges: ["nonsense"] } }, hrStore)).toEqual(['The view reads the edge "nonsense", which no kind of this app declares.']);
  });
});

describe("the linked record a frame view is handed", () => {
  it("is the far record as its own app tells the viewer: its label and the fields they may see there", async () => {
    const { hrStore, reader } = await readerFor(MANAGER);
    const props = pushed(hrStore, MANAGER, { linked: () => reader });
    expect(props.edges).toContainEqual({ kind: "person", from: "d1", to: NICK });
    expect(props.edges).toContainEqual({ kind: "interviewer", from: "d1", to: ANA });
    expect(props.linked?.[NICK]).toMatchObject({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", label: "Nick Daniel", app: "En Dash Org", href: "/people/person-nick", fields: { name: "Nick Daniel" } });
    // A field the far app keeps from this viewer is not handed.
    expect(JSON.stringify(props.linked)).not.toContain("salary");
  });

  it("is the no-access marker, and nothing of the record, for a viewer who may not open the far app", async () => {
    const { hrStore, reader } = await readerFor(OUTSIDER);
    const props = pushed(hrStore, OUTSIDER, { linked: () => reader, computed: () => computedOn(hrStore.schema) });
    expect(props.linked?.[NICK]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true });
    expect(JSON.stringify(props)).not.toContain("Nick Daniel");
    expect(props.node).not.toHaveProperty("who");
  });

  it("is not read where the host handed no reader, and is not handed where the frame does not read its relation", () => {
    const { hrStore } = apps();
    expect(pushed(hrStore, ADMIN).linked?.[NICK]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", unread: true });
    expect(Object.keys(pushed(hrStore, ADMIN, { reads: { edges: ["interviewer"] } }).linked ?? {})).toEqual([ANA]);
    expect(pushed(hrStore, ADMIN, { reads: undefined }).linked).toBeUndefined();
  });
});

describe("a computed value a frame view is handed walks the link through the viewer's reader", () => {
  it("reads the far record's field, and walks on from it in its own app", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const props = pushed(hrStore, ADMIN, { linked: () => reader, computed: () => computedOn(hrStore.schema) });
    expect(props.node).toMatchObject({ who: "Nick Daniel", ranBy: "Ana Ruiz", owns: 1 });
  });

  it("never through another seat's reader: one handed none reads it as not read", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    // The page's own seat's reader, registered on the graph, as the provider registers it.
    readLinkedThrough(hrStore.graph, reader);
    const props = pushed(hrStore, OUTSIDER, { computed: () => computedOn(hrStore.schema) });
    expect(JSON.stringify(props)).not.toContain("Nick Daniel");
    expect(props.node).not.toHaveProperty("who");
    readLinkedThrough(hrStore.graph, undefined);
  });
});

/** Say the frame is ready, as its client does, and hear what comes over the port it is handed. */
function ready(frame: ReturnType<typeof mountGuestView>): HostMessage[] {
  const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
  window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
  const heard: HostMessage[] = [];
  void vi.waitFor(() => expect(posted).toHaveBeenCalled()).then(() => {
    const [, , [port]] = posted.mock.calls[0]! as unknown as [HostHello, string, MessagePort[]];
    port!.onmessage = (event) => heard.push(event.data as HostMessage);
  });
  return heard;
}
const lastProps = (heard: readonly HostMessage[]) => (heard.filter((one) => one.type === "props").at(-1) as { props: GuestProps } | undefined)?.props;

describe("mountGuestView", () => {
  it("takes the viewer's reader as `linked`, and pushes the far record and the computed values that walk to it", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const element = document.createElement("div");
    document.body.appendChild(element);
    const frame = mountGuestView(element, { url: "https://cards.example/offboarding.html", view: "offboarding", store: hrStore, principal: ADMIN, input: () => ({ node: { id: "d1" } }), reads, linked: () => reader });
    const heard = ready(frame);
    await vi.waitFor(() => expect(lastProps(heard)?.node).toMatchObject({ who: "Nick Daniel", owns: 1 }));
    expect(lastProps(heard)?.linked?.[NICK]).toMatchObject({ label: "Nick Daniel" });
    frame.dispose();
    element.remove();
  });
});

describe("a frame drawn before it is handed a record of a kind with computed values", () => {
  it("fetches the evaluator once it is, and is pushed again with the record's computed values", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const element = document.createElement("div");
    document.body.appendChild(element);
    // Drawn over nothing at first, as a list is before its records arrive: no kind of what it is handed has computed values.
    let input: { node?: { id: string } } = {};
    const frame = mountGuestView(element, { url: "https://cards.example/offboarding.html", view: "offboarding", store: hrStore, principal: ADMIN, input: () => input, reads, linked: () => reader });
    const heard = ready(frame);
    await vi.waitFor(() => expect(lastProps(heard)).toBeDefined());
    expect(lastProps(heard)?.node).toBeUndefined();
    input = { node: { id: "d1" } };
    frame.update();
    await vi.waitFor(() => expect(lastProps(heard)?.node).toMatchObject({ who: "Nick Daniel", owns: 1 }));
    frame.dispose();
    element.remove();
  });

  it("disposed while the evaluator is on its way, says nothing more", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const element = document.createElement("div");
    document.body.appendChild(element);
    const frame = mountGuestView(element, { url: "https://cards.example/offboarding.html", view: "offboarding", store: hrStore, principal: ADMIN, input: () => ({ node: { id: "d1" } }), reads, linked: () => reader });
    const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
    window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
    frame.dispose();
    await new Promise((done) => setTimeout(done, 50));
    expect(posted).not.toHaveBeenCalled();
    element.remove();
  });
});

const roots: { unmount(): void }[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount());
  document.body.innerHTML = "";
});

/** A frame view registered as a host keeps one, drawn over d1 under a provider handed the Org app's host, for a seat; drawn again for another with `seat`. */
async function drawnFor(principal: Principal) {
  const { hrApp, hrStore, host } = apps();
  const views = registerFrameView(createViews(hrApp.schema as never) as unknown as ReactViewRegistry<AnySchema>, { url: "https://cards.example/offboarding.html", manifest: { name: "offboarding", attach: "departure", cardinality: "one", reads } });
  const View = views.lookup("departure" as never, { cardinality: "one", fidelity: "full" }) as ViewComponent<AnySchema>;
  const element = document.createElement("div");
  document.body.appendChild(element);
  const root = createRoot(element);
  roots.push(root);
  const draw = (seat: Principal) =>
    act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={hrStore} views={views} principal={seat} linkedRecords={host}>
          <View node={hrStore.graph.getNode("d1") as never} fidelity="full" cardinality="one" mode="fullscreen" selected={false} />
        </GraviewProvider>,
      );
    });
  await draw(principal);
  let frame: HTMLIFrameElement | null = null;
  await act(async () => void (await vi.waitFor(() => expect((frame = element.querySelector<HTMLIFrameElement>('iframe[data-guest-view="offboarding"]'))).not.toBeNull())));
  const posted = vi.spyOn(frame!.contentWindow!, "postMessage");
  window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame!.contentWindow }));
  const heard: HostMessage[] = [];
  await act(async () => void (await vi.waitFor(() => expect(posted).toHaveBeenCalled())));
  const [, , [port]] = posted.mock.calls[0]! as unknown as [HostHello, string, MessagePort[]];
  port!.onmessage = (event) => heard.push(event.data as HostMessage);
  return { heard, element, draw };
}

describe("registerFrameView, under a provider handed another app's host", () => {
  it("hands the frame the page's reader for its seat: the far record is pushed once it is read, and walked to", async () => {
    const { heard } = await drawnFor(MANAGER);
    await act(async () => void (await vi.waitFor(() => expect((lastProps(heard)?.linked?.[NICK] as { label?: string } | undefined)?.label).toBe("Nick Daniel"))));
    const props = lastProps(heard)!;
    expect(props.node).toMatchObject({ who: "Nick Daniel", ranBy: "Ana Ruiz" });
    expect(JSON.stringify(heard)).not.toContain("salary");
  });

  it("hands a seat that may not open the far app the no-access marker, and nothing of the record", async () => {
    const { heard } = await drawnFor(OUTSIDER);
    await act(async () => void (await vi.waitFor(() => expect(lastProps(heard)?.linked?.[NICK]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true }))));
    expect(JSON.stringify(heard)).not.toContain("Nick Daniel");
  });

  it("never hands the seat before's answers as the seat switches: the frame drawn for the next seat reads them as that seat", async () => {
    const { element, draw } = await drawnFor(ADMIN);
    const before = element.querySelector<HTMLIFrameElement>('iframe[data-guest-view="offboarding"]')!;
    const posts: unknown[] = [];
    // Every frame drawn from here on: what it is handed over the port it is given.
    const watch = (frame: HTMLIFrameElement) => {
      const posted = vi.spyOn(frame.contentWindow!, "postMessage");
      return () => {
        const call = posted.mock.calls[0] as unknown as [HostHello, string, MessagePort[]] | undefined;
        if (call) call[2][0]!.onmessage = (event) => posts.push(event.data);
        return call !== undefined;
      };
    };
    await draw(OUTSIDER);
    let frame: HTMLIFrameElement | null = null;
    await act(async () => void (await vi.waitFor(() => expect((frame = element.querySelector<HTMLIFrameElement>('iframe[data-guest-view="offboarding"]'))).not.toBeNull())));
    expect(frame).not.toBe(before);
    const heard = watch(frame!);
    window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame!.contentWindow }));
    await act(async () => void (await vi.waitFor(() => expect(heard()).toBe(true))));
    await act(async () => void (await vi.waitFor(() => expect(lastProps(posts as HostMessage[])?.linked?.[NICK]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true }))));
    expect(JSON.stringify(posts)).not.toContain("Nick Daniel");
  });
});

describe("the frame's client", () => {
  it("reads a record's linked records by the relation, in the link's order, as the host handed them", async () => {
    const channel = new MessageChannel();
    let heard: ((event: MessageEvent) => void) | undefined;
    const { guest } = openGuest({ listen: (one) => ((heard = one), () => undefined), fromHost: () => true, ready: () => undefined });
    heard!({ data: { graview: "host-hello", protocol: GUEST_PROTOCOL, nonce: "n", view: "offboarding" }, ports: [channel.port2] } as unknown as MessageEvent);
    const { hrStore, reader } = await readerFor(OUTSIDER);
    const props = pushed(hrStore, OUTSIDER, { linked: () => reader });
    const got = new Promise<GuestProps>((done) => guest.subscribe(done));
    channel.port1.postMessage({ type: "props", props, push: 1 } satisfies HostMessage);
    const now = await got;
    expect(guest.linked(now.node, "person")).toEqual([{ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true }]);
    expect(guest.linked(now.node, "interviewer")).toEqual([{ address: "@nick/en-dash-org", kind: "person", id: "person-ana", denied: true }]);
    expect(guest.linked(now.node, "nothing")).toEqual([]);
    expect(guest.linked(undefined, "person")).toEqual([]);
    guest.close();
    channel.port1.close();
  });
});
