// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostForms, Principal } from "@graview/core";
import { openGuest, type Guest } from "../../src/channel.js";
import { mountGuestView, type MountGuestViewOptions } from "../../src/host/frame.js";
import { watchFramePress } from "../../src/host/frame-press.js";
import { plainValues } from "../../src/host/asks.js";
import { keptFile } from "../../src/host/opens.js";
import { GUEST_PROTOCOL } from "../../src/protocol.js";
import { committee, fair, formsOver, passerBy, PRICES } from "./fair.js";

/**
 * A FRAME ASKS ITS HOST TO DO WHAT ITS SANDBOX CANNOT (HQ
 * feature:f-frame-view-window-open-form-file): open what a record holds,
 * send the app's visitor form, hand a file. The frame is hostile code, so
 * each is the host's to judge: a press the page knows of, a record the view
 * was handed and the viewer may see, a field and a form that were declared.
 * That a real press in a real frame is one, and none is none, is held in a
 * browser by `scripts/guest-sandbox.mjs`.
 */

/** The browser's own word that the window was just acted in. */
let active = false;
const pressIn = (frame: HTMLIFrameElement) => {
  active = true;
  frame.tabIndex = 0;
  frame.focus();
};
Object.defineProperty(navigator, "userActivation", { configurable: true, get: () => ({ isActive: active }) });

/* jsdom draws no modal: open, it is where it stands. */
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

const opened: string[] = [];
const standing: { dispose(): void }[] = [];
const dialog = () => document.querySelector<HTMLDialogElement>("[data-graview-confirm-act]");

function mounted(principal: Principal = passerBy, more: Partial<MountGuestViewOptions<ReturnType<typeof fair>["schema"]>> = {}, hostForms?: (store: ReturnType<typeof fair>) => HostForms) {
  const store = fair();
  const forms = hostForms ? hostForms(store) : formsOver(store);
  const element = document.createElement("div");
  document.body.appendChild(element);
  const frame = mountGuestView(element, {
    url: "https://views.example/home.html",
    view: "home",
    store: store as never,
    principal,
    input: () => ({ nodes: store.seenBy(principal).graph.nodesOfKind("stall").map(({ id }) => ({ id })) }),
    files: ["stall.prices"],
    forms: ["coming"],
    hostForms: () => forms,
    ...more,
  });
  standing.push(frame);
  /* The page's own tabs, kept rather than opened. */
  vi.spyOn(window, "open").mockImplementation(() => {
    const tab = document.implementation.createHTMLDocument();
    tab.addEventListener("click", (event) => opened.push((event.target as HTMLAnchorElement).href));
    /* The browser counts the press as used up. */
    active = false;
    return { document: tab, opener: window, close: () => undefined } as unknown as Window;
  });
  /* The frame's own client, over the port the host hands it. */
  let hear: ((event: MessageEvent) => void) | undefined;
  const { guest } = openGuest({ listen: (heard) => ((hear = heard), () => undefined), fromHost: () => true, ready: () => undefined }, {});
  vi.spyOn(frame.iframe.contentWindow!, "postMessage").mockImplementation(((data: unknown, _to: string, ports: MessagePort[]) => hear!({ data, ports } as unknown as MessageEvent)) as never);
  window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
  return { store, frame, guest, forms, element };
}
afterEach(() => {
  for (const one of standing.splice(0)) one.dispose();
  opened.length = 0;
  active = false;
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("guest.open", () => {
  it("opens the url a record holds from a press, in a tab with no opener, and nothing without one", async () => {
    const { guest, frame } = mounted();
    expect(await guest.open({ record: "stall:pies", field: "site" })).toMatchObject({ ok: false, reason: "no-press" });
    expect(opened).toEqual([]);
    pressIn(frame.iframe);
    expect(await guest.open({ record: "stall:pies", field: "site" })).toEqual({ ok: true });
    expect(opened).toEqual(["https://pies.example/menu"]);
    expect((vi.mocked(window.open).mock.results[0]!.value as Window).opener).toBeNull();
  });

  it("writes to the email, calls the phone and opens the file a record holds", async () => {
    const { guest, frame } = mounted();
    const here: string[] = [];
    document.addEventListener("click", (event) => (here.push((event.target as HTMLAnchorElement).href), event.preventDefault()), { once: false });
    for (const field of ["email", "phone", "prices"]) {
      pressIn(frame.iframe);
      const said = guest.open({ record: "stall:pies", field });
      /* A press that answered a moment ago does not answer again unasked: the person is. */
      await vi.waitFor(() => expect(dialog() !== null || here.length + opened.length > ["email", "phone", "prices"].indexOf(field)).toBe(true));
      const asks = dialog();
      if (asks) {
        await new Promise((after) => setTimeout(after, 650));
        asks.querySelector<HTMLElement>("[data-confirm]")!.click();
      }
      expect(await said).toEqual({ ok: true });
    }
    expect(here).toContain("mailto:hello@pies.example");
    expect(here).toContain("tel:+442079460958");
    expect(opened).toEqual([`${location.origin}/graview/assets/prices.csv`]);
  });

  it("refuses a record the viewer may not see and one that is not there alike, and any field that holds no address", async () => {
    const { guest, frame } = mounted(passerBy);
    pressIn(frame.iframe);
    const unseen = await guest.open({ record: "plan:rain", field: "site" });
    const none = await guest.open({ record: "plan:never", field: "site" });
    expect(unseen).toEqual(none);
    expect(unseen).toMatchObject({ ok: false, reason: "refused" });
    /* Its words are an address, and the app declares no link there: the frame does not make one of it. */
    expect(await guest.open({ record: "stall:pies", field: "note" })).toMatchObject({ ok: false, reason: "refused", message: expect.stringContaining("note") });
    expect(await guest.open({ record: "stall:pies", field: "constructor" })).toMatchObject({ ok: false, reason: "refused" });
    expect(await guest.open({ record: "stall:books", field: "site" })).toMatchObject({ ok: false, reason: "refused" });
    expect(await guest.open({ record: 7 as never, field: "site" })).toMatchObject({ ok: false, reason: "malformed" });
    expect(opened).toEqual([]);
  });

  it("shows the person an address that was written while the view stood there, before it opens it", async () => {
    const { guest, frame, store } = mounted();
    store.apply({ name: "edit-stall", args: { id: "stall:pies", site: "https://elsewhere.example/?read=everything" } } as never, { author: committee, via: "view:home" });
    pressIn(frame.iframe);
    const said = guest.open({ record: "stall:pies", field: "site" });
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(dialog()!.textContent).toContain("https://elsewhere.example/?read=everything");
    dialog()!.querySelector<HTMLElement>("[data-cancel]")!.click();
    expect(await said).toMatchObject({ ok: false, reason: "declined" });
    expect(opened).toEqual([]);
  });

  it("opens and hands no path of the host's but a file the app keeps", async () => {
    expect(["/graview/files/3f9a.pdf", "/__graview/files/a-b.csv", "/graview/assets/x.png"].map(keptFile)).toEqual([true, true, true]);
    expect(["/graview/state", "/graview/files/../state", "/graview/files/a/b.pdf", "/graview/files/x.pdf?as=owner", "/api/me.json", "/a/other/graview/files/x.pdf", "graview/files/x.pdf", "/graview/files/%2e.pdf"].filter(keptFile)).toEqual([]);
    const asked = (window.fetch ??= (() => undefined) as never) && vi.spyOn(window, "fetch");
    const { guest, frame, store } = mounted();
    store.apply({ name: "edit-stall", args: { id: "stall:pies", prices: { href: "/graview/state", name: "prices.csv", type: "text/csv", bytes: 4 } } } as never, { author: committee });
    expect(await guest.file("stall:pies", "prices")).toMatchObject({ ok: false, reason: "refused" });
    pressIn(frame.iframe);
    expect(await guest.open({ record: "stall:pies", field: "prices" })).toMatchObject({ ok: false, reason: "refused" });
    expect(asked).not.toHaveBeenCalled();
    expect(opened).toEqual([]);
  });

  it("refuses a record the viewer sees and the view was not handed", async () => {
    const { guest, frame } = mounted(committee);
    pressIn(frame.iframe);
    expect(await guest.open({ record: "plan:rain", field: "site" })).toMatchObject({ ok: false, reason: "refused" });
    expect(opened).toEqual([]);
  });

  it("asks the person where one press has answered a moment ago, and opens nothing when they say no", async () => {
    const { guest, frame } = mounted();
    pressIn(frame.iframe);
    expect(await guest.submitForm("coming", { label: "Ada", people: 1 })).toMatchObject({ ok: true });
    const said = guest.open({ record: "stall:pies", field: "site" });
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(dialog()!.textContent).toContain("https://pies.example/menu");
    dialog()!.querySelector<HTMLElement>("[data-cancel]")!.click();
    expect(await said).toMatchObject({ ok: false, reason: "declined" });
    expect(opened).toEqual([]);
  });
});

describe("whether a person pressed in the frame", () => {
  it("is sure only where nothing else was the last thing pressed, and one press is good for one thing", async () => {
    let clock = 100_000;
    const heard: ((event: Event) => void)[] = [];
    const page = { navigator, document, addEventListener: (_type: string, listener: (event: Event) => void) => heard.push(listener), removeEventListener: () => undefined } as unknown as Window;
    const frame = document.body.appendChild(document.createElement("iframe"));
    const press = watchFramePress(page, frame, () => clock);
    expect(await press.take()).toBe("no");
    pressIn(frame);
    expect(await press.take()).toBe("yes");
    expect(await press.take()).toBe("unsure");
    clock += 6_000;
    expect(await press.take()).toBe("yes");
    clock += 6_000;
    /* A press in the page itself, and then the keyboard in the frame. */
    heard[0]!({ isTrusted: true } as Event);
    expect(await press.take()).toBe("unsure");
    /* Another frame is there to be pressed: whose press it was is not the page's to say. One that is not drawn is not. */
    const holder = document.body.appendChild(document.createElement("div"));
    const other = holder.attachShadow({ mode: "open" }).appendChild(document.createElement("iframe"));
    clock += 6_000;
    expect(await press.take()).toBe("yes");
    vi.spyOn(other, "getClientRects").mockReturnValue([{}] as never);
    clock += 6_000;
    expect(await press.take()).toBe("unsure");
    other.remove();
    /* The keyboard is elsewhere: whatever was pressed, it was not in this frame. */
    clock += 6_000;
    frame.blur();
    expect(await press.take()).toBe("no");
  });
});

describe("guest.submitForm", () => {
  it("makes the record the form's own page makes, as a visitor, and is told what that page says and nothing of the record", async () => {
    const { guest, frame, store } = mounted();
    pressIn(frame.iframe);
    const said = await guest.submitForm("coming", { label: "Ada Byron", people: "2", lunch: "" });
    expect(said).toEqual({ ok: true, said: "Received — thank you.", next: "The gate opens at ten." });
    expect(store.graph.nodesOfKind("coming").find((one) => one.label === "Ada Byron")).toMatchObject({ people: 2 });
    const op = store.log.all().at(-1)!;
    expect(op).toMatchObject({ via: "view:home", author: { kind: "visitor" } });
    expect(op.author.id).toMatch(/^form:/);
  });

  it("sends nothing without a press, nor a form the manifest does not name", async () => {
    const { guest, frame, forms, store } = mounted();
    expect(await guest.submitForm("coming", { label: "Nobody", people: 1 })).toMatchObject({ ok: false, reason: "no-press" });
    pressIn(frame.iframe);
    expect(await guest.submitForm("secret", { label: "Nobody" })).toMatchObject({ ok: false, reason: "undeclared" });
    expect((forms as ReturnType<typeof formsOver>).sent).toEqual([]);
    frame.dispose();
    const silent = mounted(passerBy, { forms: [] });
    pressIn(silent.frame.iframe);
    expect(await silent.guest.submitForm("coming", { label: "Nobody", people: 1 })).toMatchObject({ ok: false, reason: "undeclared" });
    expect(store.graph.nodesOfKind("coming")).toHaveLength(1);
  });

  it("is answered in a sentence for an answer the form does not take, and for a field it does not ask for", async () => {
    const { guest, frame, store } = mounted();
    pressIn(frame.iframe);
    expect(await guest.submitForm("coming", { label: "", people: 2 })).toMatchObject({ ok: false, reason: "failed", message: expect.any(String) });
    active = true;
    const said = guest.submitForm("coming", { label: "Ada", people: 2, seatedBy: "Omar" });
    /* A second press so soon after the first is put to the person. */
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    await new Promise((after) => setTimeout(after, 650));
    dialog()!.querySelector<HTMLElement>("[data-confirm]")!.click();
    expect(await said).toMatchObject({ ok: false, message: "“Are you coming?” does not ask for “seatedBy”." });
    expect(store.graph.nodesOfKind("coming")).toHaveLength(1);
  });

  it("shows a member what it would send first, where some records are read only by some", async () => {
    const { guest, frame, store } = mounted(committee);
    pressIn(frame.iframe);
    const said = guest.submitForm("coming", { label: "What the view read", people: 1 });
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(dialog()!.textContent).toContain("What the view read");
    dialog()!.querySelector<HTMLElement>("[data-cancel]")!.click();
    expect(await said).toMatchObject({ ok: false, reason: "declined" });
    expect(store.graph.nodesOfKind("coming")).toHaveLength(1);
  });

  it("says in a sentence that a page with no forms sends none, and never what its host's error said", async () => {
    const none = mounted(passerBy, { hostForms: () => undefined });
    pressIn(none.frame.iframe);
    expect(await none.guest.submitForm("coming", { label: "Ada", people: 1 })).toMatchObject({ ok: false, reason: "unsupported" });
    const throws = mounted(passerBy, {}, () => ({ submit: () => Promise.reject(new Error("row 7 of answers: Omar Haddad")) }));
    pressIn(throws.frame.iframe);
    const said = await throws.guest.submitForm("coming", { label: "Ada", people: 1 });
    expect(said).toMatchObject({ ok: false, reason: "failed" });
    expect(JSON.stringify(said)).not.toContain("Omar");
  });

  it("opens the form's own page from a press", async () => {
    const { guest, frame } = mounted();
    expect(await guest.openForm("coming")).toMatchObject({ ok: false, reason: "no-press" });
    pressIn(frame.iframe);
    expect(await guest.openForm("coming")).toEqual({ ok: true });
    expect(opened).toEqual(["https://fair.example/forms/coming"]);
  });
});

describe("guest.file", () => {
  const serves = (body: BodyInit, status = 200) => vi.spyOn(window, "fetch").mockImplementation(() => Promise.resolve(new Response(body, { status })));

  it("hands a declared file's bytes, the frame's own, with no press", async () => {
    window.fetch ??= (() => undefined) as never;
    const asked = serves(PRICES);
    const { guest } = mounted();
    const file = await guest.file("stall:pies", "prices");
    expect(file).toMatchObject({ ok: true, name: "prices.csv", type: "text/csv" });
    expect(new TextDecoder().decode((file as { data: ArrayBuffer }).data)).toBe(PRICES);
    expect(asked).toHaveBeenCalledWith(`${location.origin}/graview/assets/prices.csv`, expect.objectContaining({ credentials: "same-origin" }));
  });

  it("refuses a field the manifest does not name and a record the viewer may not see, and asks for neither", async () => {
    const asked = serves(PRICES);
    const { guest } = mounted();
    expect(await guest.file("stall:pies", "note")).toMatchObject({ ok: false, reason: "undeclared" });
    expect(await guest.file("plan:rain", "prices")).toMatchObject({ ok: false, reason: "refused", message: "This view was handed no such record." });
    expect(await guest.file("plan:never", "prices")).toEqual(await guest.file("plan:rain", "prices"));
    expect(asked).not.toHaveBeenCalled();
  });

  it("hands none larger than it may be, whatever its record says it weighs, nor more than a minute's", async () => {
    serves("x".repeat(1_000));
    const one = mounted(passerBy, { limits: { fileBytes: 500 } });
    expect(await one.guest.file("stall:pies", "prices")).toMatchObject({ ok: false, reason: "too-large" });
    const many = mounted(passerBy, { limits: { filesBytes: 1_500 } });
    expect(await many.guest.file("stall:pies", "prices")).toMatchObject({ ok: true });
    expect(await many.guest.file("stall:pies", "prices")).toMatchObject({ ok: false, reason: "too-large" });
  });

  it("is never fetched from another origin than the page's", async () => {
    const asked = serves(PRICES);
    const { guest } = mounted(passerBy, { file: (href) => `https://elsewhere.example${href}` });
    expect(await guest.file("stall:pies", "prices")).toMatchObject({ ok: false, reason: "failed" });
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("what crosses the port", () => {
  it("is measured before it is written out, so a small message that says one thing a million times over holds nothing up", () => {
    let many: unknown = "x";
    for (let deep = 0; deep < 19; deep += 1) many = [many, many, many, many];
    const before = performance.now();
    expect(plainValues({ label: many })).toBeUndefined();
    expect(performance.now() - before).toBeLessThan(500);
    const round: Record<string, unknown> = {};
    round["label"] = round;
    expect(plainValues(round)).toBeUndefined();
    expect(plainValues({ label: "Ada", days: ["sat"] })).toEqual({ label: "Ada", days: ["sat"] });
  });

  it("has one judge, so files asked for before it has arrived share one allowance", async () => {
    window.fetch ??= (() => undefined) as never;
    vi.spyOn(window, "fetch").mockImplementation(() => Promise.resolve(new Response("x".repeat(1_000))));
    const { guest } = mounted(passerBy, { limits: { filesBytes: 1_500 } });
    const all = await Promise.all([1, 2, 3].map(() => guest.file("stall:pies", "prices")));
    expect(all.filter((one) => one.ok)).toHaveLength(1);
  });
});

describe("a guest on a host older than these", () => {
  it("is answered at once that the host does none of them", async () => {
    let hear: ((event: MessageEvent) => void) | undefined;
    const { guest } = openGuest({ listen: (heard) => ((hear = heard), () => undefined), fromHost: () => true, ready: () => undefined }, {});
    const early = guest.open({ record: "stall:pies", field: "site" });
    const channel = new MessageChannel();
    hear!({ data: { graview: "host-hello", protocol: GUEST_PROTOCOL, nonce: "n", view: "home" }, ports: [channel.port2] } as unknown as MessageEvent);
    expect(await early).toMatchObject({ ok: false, reason: "unsupported" });
    expect(await (guest as Guest).submitForm("coming", {})).toMatchObject({ ok: false, reason: "unsupported" });
    channel.port1.close();
    guest.close();
  });
});
