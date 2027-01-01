// @vitest-environment jsdom
import "@graview/core/serving";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Store, type Principal } from "@graview/core";
import { openGuest } from "../../src/channel.js";
import { mountGuestView, MOST_HOST_ACTS_WAITING, type HostActBy, type HostActCall, type HostActs, type MountGuestViewOptions } from "../../src/host/frame.js";
import { checkFrameView } from "../../src/host/manifest.js";
import { GUEST_PROTOCOL } from "../../src/protocol.js";
import { committee, fair, fairApp, fairSeed, passerBy } from "./fair.js";

/**
 * A HOST ANSWERS A FRAME VIEW'S ACTS (Graview HQ feature:f-frame-host-acts-hook).
 * A frame's act is the viewer's own click, applied by the page's store, or
 * — where the host's code says so (`hostActs`) — answered by the host in
 * its own time, through its own door, and the frame told what it said.
 * For somebody who has not joined, a frame runs only the acts its manifest
 * lists (`visitorActs`), each granted them by name, and only from a press.
 * The frame is somebody's code: none of this is its to say.
 */
const realNow = Date.now.bind(Date);
let active = false;
Object.defineProperty(navigator, "userActivation", { configurable: true, get: () => ({ isActive: active }) });
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};
const standing: { dispose(): void }[] = [];
const dialog = () => document.querySelector<HTMLDialogElement>("dialog[data-graview-confirm-act]");

function mounted(principal: Principal, more: Partial<MountGuestViewOptions<ReturnType<typeof fair>["schema"]>> = {}) {
  /* A view that has stood a while: what the person pressed to come here is long past. */
  vi.spyOn(Date, "now").mockImplementation(() => realNow() + 60_000);
  const store = (more.store as ReturnType<typeof fair> | undefined) ?? fair();
  const element = document.body.appendChild(document.createElement("div"));
  const frame = mountGuestView(element, { url: "https://views.example/home.html", view: "home", store: store as never, principal, input: () => ({ nodes: store.seenBy(principal).graph.nodesOfKind("stall").map(({ id }) => ({ id })) }), ...more });
  standing.push(frame);
  let hear: ((event: MessageEvent) => void) | undefined;
  const { guest } = openGuest({ listen: (heard) => ((hear = heard), () => undefined), fromHost: () => true, ready: () => undefined }, {});
  vi.spyOn(frame.iframe.contentWindow!, "postMessage").mockImplementation(((data: unknown, _to: string, ports: MessagePort[]) => hear!({ data, ports } as unknown as MessageEvent)) as never);
  window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
  const press = () => {
    active = true;
    frame.iframe.tabIndex = 0;
    frame.iframe.focus();
  };
  /* The person says yes in the host's own dialog, once it may be answered. */
  const yes = async () => {
    await vi.waitFor(() => expect(dialog()?.open).toBe(true));
    await new Promise((after) => setTimeout(after, 650));
    dialog()!.querySelector<HTMLElement>("[data-confirm]")!.click();
  };
  const coming = () => store.graph.nodesOfKind("coming").length;
  return { store, frame, guest, press, yes, coming };
}

/** A host's door that keeps what it is asked, and answers as it is told. */
function door(answer: (calls: readonly HostActCall[]) => ReturnType<HostActs["run"]> = () => Promise.resolve({ ok: true, intent: "Ada is coming, at the gate" })) {
  const asked: { calls: readonly HostActCall[]; by: HostActBy }[] = [];
  const hostActs: HostActs = { takes: (name) => name === "say-coming", run: (calls, by) => (asked.push({ calls, by }), answer(calls)) };
  return { asked, hostActs };
}
const ada = { label: "Ada", people: 2 };

afterEach(() => {
  for (const one of standing.splice(0)) one.dispose();
  active = false;
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("a frame's act, answered by its host", () => {
  it("is handed to the host's door, not the page's store, and the frame is told what the host said", async () => {
    const { asked, hostActs } = door();
    const { guest, press, yes, coming, store } = mounted(passerBy, { visitorActs: ["say-coming"], hostActs });
    const before = coming();
    press();
    const said = guest.act("say-coming", ada);
    await yes();
    expect(await said).toMatchObject({ ok: true, intent: "Ada is coming, at the gate" });
    expect(asked).toHaveLength(1);
    expect(asked[0]!.calls).toEqual([{ name: "say-coming", args: ada }]);
    expect(asked[0]!.by).toMatchObject({ view: "home", principal: passerBy, pressed: true });
    expect(coming()).toBe(before);
    expect(store.log.all().some((op) => op.via === "view:home")).toBe(false);
  });

  it("tells the frame the host's refusal, in the host's words", async () => {
    const { asked, hostActs } = door(() => Promise.resolve({ ok: false, reason: "rate-limited", message: "Too many answers from here today." }));
    const { guest, press, yes } = mounted(passerBy, { visitorActs: ["say-coming"], hostActs });
    press();
    const said = guest.act("say-coming", ada);
    await yes();
    expect(await said).toMatchObject({ ok: false, reason: "rate-limited", message: "Too many answers from here today." });
    expect(asked).toHaveLength(1);
  });

  it("says a reason the protocol does not know as refused, and a host that throws as not applied", async () => {
    let throws = false;
    const { hostActs } = door(() => (throws ? Promise.reject(new Error("the door's own secret")) : Promise.resolve({ ok: false, reason: "teapot" as never, message: "" })));
    const { guest, press, yes } = mounted(committee, { hostActs });
    press();
    const odd = guest.act("say-coming", ada);
    await yes();
    expect(await odd).toMatchObject({ ok: false, reason: "refused", message: "This was not done." });
    throws = true;
    press();
    const thrown = guest.act("say-coming", ada);
    await yes();
    const answer = await thrown;
    expect(answer).toMatchObject({ ok: false, reason: "failed" });
    expect(JSON.stringify(answer)).not.toContain("secret");
  });

  it("tells nobody what the host answers once the view is gone, and tells the host it went", async () => {
    let answer: (value: { ok: true }) => void = () => undefined;
    const { asked, hostActs } = door(() => new Promise((done) => (answer = done)));
    const { guest, press, yes, frame } = mounted(passerBy, { visitorActs: ["say-coming"], hostActs });
    press();
    let heard = false;
    void guest.act("say-coming", ada).then(() => (heard = true));
    await yes();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    frame.dispose();
    expect(asked[0]!.by.signal.aborted).toBe(true);
    answer({ ok: true });
    await new Promise((after) => setTimeout(after, 20));
    expect(heard).toBe(false);
  });

  it("hands the host only arguments the act takes, judged as the seat", async () => {
    const { asked, hostActs } = door();
    const { guest, press } = mounted(passerBy, { visitorActs: ["say-coming"], hostActs });
    press();
    expect(await guest.act("say-coming", { label: "Ada", people: 400 })).toMatchObject({ ok: false, reason: "failed" });
    expect(asked).toEqual([]);
  });

  it("is judged again once the person says yes: an act the seat lost meanwhile is not handed on", async () => {
    const { asked, hostActs } = door();
    const { guest, press, store } = mounted(passerBy, { visitorActs: ["say-coming"], hostActs });
    press();
    const said = guest.act("say-coming", ada);
    await vi.waitFor(() => expect(dialog()?.open).toBe(true));
    vi.spyOn(store, "permittedMutations").mockReturnValue([]);
    await new Promise((after) => setTimeout(after, 650));
    dialog()!.querySelector<HTMLElement>("[data-confirm]")!.click();
    expect(await said).toMatchObject({ ok: false, reason: "refused" });
    expect(asked).toEqual([]);
  });

  it("lists no act for somebody who has not joined where the host answers acts and names none, and takes only a list of names", async () => {
    const { asked, hostActs } = door();
    const unlisted = mounted(passerBy, { hostActs, visitorActs: undefined });
    unlisted.press();
    expect(await unlisted.guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "undeclared" });
    const string = mounted(passerBy, { hostActs, visitorActs: "say-coming-and-more" as never });
    string.press();
    expect(await string.guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "undeclared" });
    expect(asked).toEqual([]);
  });

  it(`answers no more than ${MOST_HOST_ACTS_WAITING} at once: one more is refused, rate-limited`, async () => {
    const { asked, hostActs } = door(() => new Promise(() => undefined));
    /* An app whose every member reads every record: no dialog stands between a member's act and the host. */
    const open = new Store({ schema: fairApp.schema, mutations: fairApp.mutations ?? [], policy: { grants: fairApp.policy!.grants }, snapshot: fairSeed as never });
    const { guest } = mounted(committee, { hostActs, store: open as never });
    for (let at = 0; at < MOST_HOST_ACTS_WAITING; at += 1) void guest.act("say-coming", ada);
    await vi.waitFor(() => expect(asked).toHaveLength(MOST_HOST_ACTS_WAITING));
    expect(await guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "rate-limited" });
    expect(asked).toHaveLength(MOST_HOST_ACTS_WAITING);
    expect(dialog()).toBeNull();
  });

  it("leaves the store to apply an act the host does not take, as the viewer's own click", async () => {
    const { asked, hostActs } = door();
    const { guest, press, yes, coming } = mounted(committee, { hostActs: { ...hostActs, takes: (name) => name === "edit-stall" } });
    const before = coming();
    press();
    const said = guest.act("say-coming", ada);
    await yes();
    expect(await said).toMatchObject({ ok: true });
    expect(asked).toEqual([]);
    expect(coming()).toBe(before + 1);
  });

  it("is refused unasked where the seat may not do it, and so is one `takes` throws on", async () => {
    const { asked, hostActs } = door();
    const reader: Principal = { kind: "human", id: "person:otto", roles: [] };
    const { guest, press } = mounted(reader, { hostActs });
    press();
    expect(await guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "refused" });
    expect(asked).toEqual([]);
    const throwing = mounted(committee, { hostActs: { ...hostActs, takes: () => { throw new Error("no"); } } });
    throwing.press();
    const said = throwing.guest.act("say-coming", ada);
    await throwing.yes();
    expect(await said).toMatchObject({ ok: true });
    expect(asked).toEqual([]);
  });

  it("needs a press for a person on the link, as for a visitor", async () => {
    const { asked, hostActs } = door();
    const onTheLink: Principal = { kind: "human", id: "person:una", roles: ["committee"], linkVisitor: true };
    const { guest } = mounted(onTheLink, { hostActs });
    expect(await guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "press-only" });
    expect(asked).toEqual([]);
  });
});

describe("a frame's act for somebody who has not joined", () => {
  it("is refused unless the manifest lists it, and the host is never asked", async () => {
    const { asked, hostActs } = door();
    const { guest, press } = mounted(passerBy, { visitorActs: [], hostActs });
    press();
    expect(await guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "undeclared", message: expect.stringContaining("visitorActs") });
    expect(asked).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it("is refused with nothing pressed, and nobody is asked", async () => {
    const { asked, hostActs } = door();
    const { guest } = mounted(passerBy, { visitorActs: ["say-coming"], hostActs });
    expect(await guest.act("say-coming", ada)).toMatchObject({ ok: false, reason: "press-only" });
    expect(asked).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it("runs, from a press, through the store where no host answers it", async () => {
    const { guest, press, yes, coming } = mounted(passerBy, { visitorActs: ["say-coming"] });
    const before = coming();
    press();
    const said = guest.act("say-coming", ada);
    await yes();
    expect(await said).toMatchObject({ ok: true });
    expect(coming()).toBe(before + 1);
  });

  it("is told only of the acts listed for it", async () => {
    const listed = mounted(passerBy, { visitorActs: ["say-coming"] });
    await vi.waitFor(() => expect(listed.guest.props).toBeDefined());
    expect(listed.guest.props!.acts.map((one) => one.name)).toEqual(["say-coming"]);
    const none = mounted(passerBy);
    await vi.waitFor(() => expect(none.guest.props).toBeDefined());
    expect(none.guest.props!.acts).toEqual([]);
  });

  it("is listed only where the app grants it to visitors by name, never by a grant to everybody", () => {
    const store = fair();
    const front = { name: "front", attach: "home", cardinality: "many" } as const;
    expect(checkFrameView({ ...front, visitorActs: ["say-coming"] }, store)).toEqual([]);
    expect(checkFrameView({ ...front, visitorActs: ["say-coming"] }, fairApp as never)).toEqual([]);
    expect(checkFrameView({ ...front, visitorActs: ["fly"] }, store)).toEqual([expect.stringContaining('"fly", which is no act')]);
    expect(checkFrameView({ ...front, visitorActs: ["edit-stall"] }, store)).toEqual([expect.stringContaining('roles ["visitor"]')]);
    const everybody = { ...fairApp, policy: { ...fairApp.policy!, grants: [{ roles: "*" as const, visitors: true, mutations: ["edit-stall"] }] } };
    expect(checkFrameView({ ...front, visitorActs: ["edit-stall"] }, everybody as never)).toEqual([expect.stringContaining("is not enough")]);
    expect(checkFrameView({ ...front, visitorActs: "say-coming" as never }, store)).toEqual([expect.stringContaining("a list of at most 50")]);
  });
});
