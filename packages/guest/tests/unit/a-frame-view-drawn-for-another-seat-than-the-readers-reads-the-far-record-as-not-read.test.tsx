// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema, type GraviewApp, type LinkedViewer, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { linkedRecordsOver } from "@graview/core/linked";
import { createViews, GraviewProvider, useGraviewIfAny, type ReactViewRegistry, type ViewComponent } from "@graview/react/provider";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { registerFrameView } from "../../src/host/react.js";
import { GUEST_PROTOCOL, type GuestProps, type HostHello, type HostMessage } from "../../src/protocol.js";

/**
 * A FRAME VIEW DRAWN FOR ANOTHER SEAT THAN THE PAGE'S READER IS NEVER
 * HANDED THAT READER'S ANSWERS (HQ feature:f-frame-views-get-linked-reader).
 * The page reads other apps' records through one reader, made for one seat.
 * Where a frame view is drawn for another — the seat switched a render
 * before the reader follows it — the frame reads the far record as not
 * read, never as the reader's seat was told it.
 */
const STAFF: Principal = { kind: "human", id: "u:staff", roles: ["staff"] };
const seat: { as: Principal | undefined } = { as: undefined };

vi.mock("@graview/react/provider", async (actual) => {
  const real = await actual<typeof import("@graview/react/provider")>();
  // The provider as a frame view reads it, its seat put in another's place where the test says, its reader left as it was made.
  return { ...real, useGraview: () => ({ ...real.useGraview(), ...(seat.as ? { principal: seat.as } : {}) }) };
});

const org = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash Org",
  kinds: { person: { fields: { name: { type: "string", required: true } }, label: "{name}" } },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
} as unknown as GraviewDocument;

const hr = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash HR",
  kinds: { departure: { fields: { lastDay: { type: "date" } }, edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" } }, label: "{lastDay}" } },
  acts: { "add-departure": { title: "Add a departure", creates: "departure" } },
} as unknown as GraviewDocument;

const compiled = (doc: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};

const NICK = "@nick/en-dash-org/person:person-nick";

describe("a frame view drawn for a seat the page's reader was not made for", () => {
  it("reads the far record as not read, and is handed nothing of it", async () => {
    const orgApp = compiled(org);
    const orgStore = new Store<AnySchema>({ schema: orgApp.schema, mutations: orgApp.mutations ?? [], snapshot: { nodes: [{ id: "person-nick", kind: "person", name: "Nick Daniel" }], edges: [] } as never });
    const linkedRecords = linkedRecordsOver({ "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer: LinkedViewer) => viewer.id === "u:nick" } });
    const hrApp = compiled(hr);
    const store = new Store<AnySchema>({ schema: hrApp.schema, mutations: hrApp.mutations ?? [], snapshot: { nodes: [{ id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick" }], edges: [] } as never });
    const views = registerFrameView(createViews(hrApp.schema as never) as unknown as ReactViewRegistry<AnySchema>, { url: "https://cards.example/offboarding.html", manifest: { name: "offboarding", attach: "departure", cardinality: "one", reads: { edges: ["person"] } } });
    const View = views.lookup("departure" as never, { cardinality: "one", fidelity: "full" }) as ViewComponent<AnySchema>;
    let readsFor: LinkedViewer | undefined;
    function Reader() {
      readsFor = useGraviewIfAny<AnySchema>()?.linkedReads?.viewer;
      return null;
    }
    const element = document.createElement("div");
    document.body.appendChild(element);
    const root = createRoot(element);
    // The page sits as Nick, whom Org opens to; the frame view is drawn for the staff seat.
    seat.as = STAFF;
    await act(async () => {
      root.render(
        <GraviewProvider<AnySchema> store={store} views={views} principal={{ kind: "human", id: "u:nick", roles: [] }} linkedRecords={linkedRecords}>
          <Reader />
          <View node={store.graph.getNode("d1") as never} fidelity="full" cardinality="one" mode="fullscreen" selected={false} />
        </GraviewProvider>,
      );
    });
    let frame: HTMLIFrameElement | null = null;
    await act(async () => void (await vi.waitFor(() => expect((frame = element.querySelector<HTMLIFrameElement>('iframe[data-guest-view="offboarding"]'))).not.toBeNull())));
    expect(readsFor).toMatchObject({ id: "u:nick" });
    const posted = vi.spyOn(frame!.contentWindow!, "postMessage");
    window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame!.contentWindow }));
    await act(async () => void (await vi.waitFor(() => expect(posted).toHaveBeenCalled())));
    const [, , [port]] = posted.mock.calls[0]! as unknown as [HostHello, string, MessagePort[]];
    const heard: HostMessage[] = [];
    port!.onmessage = (event) => heard.push(event.data as HostMessage);
    // Pushed again as the far record is read for the page's seat: the frame is still handed it as not read.
    await act(async () => {
      await vi.waitFor(() => expect(heard.some((one) => one.type === "props")).toBe(true));
      await new Promise((done) => setTimeout(done, 50));
    });
    const last = (heard.filter((one) => one.type === "props").at(-1) as { props: GuestProps }).props;
    expect(last.linked?.[NICK]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", unread: true });
    expect(JSON.stringify(heard)).not.toContain("Nick Daniel");
    seat.as = undefined;
    await act(async () => root.unmount());
    element.remove();
  });
});
