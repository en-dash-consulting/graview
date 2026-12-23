// @vitest-environment jsdom
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { allShown, ASKING, confirmActs, CONFIRM_AFTER_MS } from "../../src/host/confirm-act.js";
import { confirmsWith, forgetPageAnswers } from "../../src/host/confirming.js";
import { createGuestHost } from "../../src/host/session.js";
import type { GuestAnswer, HostMessage } from "../../src/protocol.js";

/**
 * WHAT A VIEW ASKS IS PUT TO THE PERSON AS IT WOULD BE WRITTEN, AND A NO
 * HOLDS THE WHOLE PAGE. Where the app's sight is not total and a view asks
 * for a change, the host's dialog says its text as it would be written —
 * composed, every mark that draws nothing said — wherever the host draws the
 * app, a shadow root too, with nothing of the page's own over it; a press is
 * counted for the view it was in; and a no holds every view on the page, of
 * whichever app.
 */
const DOC = {
  format: "graview-document",
  formatVersion: 1,
  name: "Workshops",
  roles: ["hr"],
  policy: { grants: [{ roles: ["hr"], mutations: "*" }] },
  kinds: {
    workshop: {
      noun: "workshop",
      plural: "workshops",
      label: "{title}",
      fields: { title: { type: "string", required: true }, note: { type: "string" } },
      edges: { person: { to: ["@nick/org/person"], cardinality: "one", description: "who runs it" } },
    },
  },
  acts: { "set-note": { title: "Set the note", on: "workshop", sets: { note: "$note" } } },
};
function store(more: readonly Record<string, unknown>[] = []): Store<AnySchema> {
  const result = compileDocument(DOC);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((one) => one.severity === "error")));
  const app = result.app as GraviewApp<AnySchema>;
  return new Store({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: { nodes: [{ id: "workshop:1", kind: "workshop", title: "Glazing" }, ...more], edges: [] } as never }) as unknown as Store<AnySchema>;
}
const ANA: Principal = { kind: "human", id: "person:ana", roles: ["hr"] };
const calls = [{ name: "set-note", args: { id: "workshop:1", note: "Kiln booked" } }];

const dialogs = HTMLDialogElement.prototype as unknown as { showModal?: () => void; close?: () => void };
dialogs.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
dialogs.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  forgetPageAnswers(document);
  delete (navigator as unknown as Record<string, unknown>)["userActivation"];
});
/* What listens for presses, for a press a browser would make (`trusted`). */
const listening: { readonly target: EventTarget; readonly type: string; readonly handler: EventListenerOrEventListenerObject }[] = [];
const listen = EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, handler: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
  if (handler) listening.push({ target: this, type, handler });
  return listen.call(this, type, handler, options);
};
/* The window's own, where it has one of its own. */
const listenOnWindow = window.addEventListener;
window.addEventListener = function (type: string, handler: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
  if (handler) listening.push({ target: window, type, handler });
  return listenOnWindow.call(window, type, handler as EventListener, options);
} as typeof window.addEventListener;
const asked = (within: ParentNode = document) => within.querySelector<HTMLDialogElement>("[data-graview-confirm-act]");
const cancel = (within: ParentNode = document) => asked(within)!.querySelector<HTMLElement>("[data-cancel]")!.click();

describe("the words the dialog says", () => {
  it("are composed, as what is written is", () => {
    expect(allShown("Cafe\u0301")).toBe("Caf\u00e9");
    expect(allShown("A\u030a")).toBe("\u00c5");
  });

  it("mark a joiner or a picture mark outside an emoji, and leave one within it", () => {
    expect(allShown("👩‍💻 ❤️‍🔥 ok ❤️")).toBe("👩‍💻 ❤️‍🔥 ok ❤️");
    expect(allShown("😀\u200dpay")).toBe("😀[U+200D]pay");
    expect(allShown("go 😀\u200d")).toBe("go 😀[U+200D]");
    expect(allShown("😀\u200d\u200d😀")).toBe("😀[U+200D][U+200D]😀");
    expect(allShown("😀\ufe0f\ufe0f")).toBe("😀\ufe0f[U+FE0F]");
    expect(allShown("a\ufe0fb")).toBe("a[U+FE0F]b");
  });

  it("are what a frame's act writes: its text composed", async () => {
    const one = store();
    const holder = document.body.appendChild(document.createElement("div"));
    const answers: GuestAnswer[] = [];
    const session = createGuestHost({
      store: one,
      principal: ANA,
      view: "sheet",
      nonce: "n",
      send: (message: HostMessage) => void (message.type === "answer" && answers.push(message)),
      confirm: confirmsWith(() => holder, { store: one, principal: ANA, view: "sheet", title: "Sheet" }),
    });
    session.receive({ type: "act", nonce: "n", id: 1, name: "set-note", args: { id: "workshop:1", note: "Cafe\u0301 at noon" } });
    await vi.waitFor(() => expect(asked()).not.toBeNull());
    expect([...asked()!.querySelectorAll("dd")].map((dd) => dd.textContent)).toContain("Caf\u00e9 at noon");
    const yes = asked()!.querySelector<HTMLElement>("[data-confirm]")!;
    await vi.waitFor(() => expect(yes.getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
    yes.click();
    await vi.waitFor(() => expect(answers).toMatchObject([{ ok: true }]));
    expect((one.graph.getNode("workshop:1") as unknown as { note: string }).note).toBe("Caf\u00e9 at noon");
  });
});

describe("a record named by an id that is shown otherwise than it is written", () => {
  it("is refused, and nothing is put to the person", async () => {
    const one = store([{ id: "workshop:cafe\u0301", kind: "workshop", title: "Raku" }]);
    const holder = document.body.appendChild(document.createElement("div"));
    const answers: GuestAnswer[] = [];
    const session = createGuestHost({
      store: one,
      principal: ANA,
      view: "sheet",
      nonce: "n",
      send: (message: HostMessage) => void (message.type === "answer" && answers.push(message)),
      confirm: confirmsWith(() => holder, { store: one, principal: ANA, view: "sheet", title: "Sheet" }),
    });
    session.receive({ type: "act", nonce: "n", id: 1, name: "set-note", args: { id: "workshop:cafe\u0301", note: "Kiln booked" } });
    await vi.waitFor(() => expect(answers).toMatchObject([{ ok: false, reason: "malformed" }]));
    expect(asked()).toBeNull();
  });
});

describe("the dialog in a shadow root the host mounts the app in", () => {
  it("wears its own look there, and stands over what is shown in that root after it", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const shadow = host.attachShadow({ mode: "open" });
    const holder = shadow.appendChild(document.createElement("div"));
    const shown: Element[] = [];
    const was = { show: dialogs.showModal, matches: Element.prototype.matches };
    dialogs.showModal = function (this: HTMLDialogElement) {
      shown.push(this);
      this.setAttribute("open", "");
    };
    Element.prototype.matches = function (this: Element, said: string) {
      return said === ":modal" ? this.hasAttribute("open") : was.matches.call(this, said);
    };
    for (const [name, size] of [["clientWidth", 1_000], ["clientHeight", 800]] as const) Object.defineProperty(document.documentElement, name, { value: size, configurable: true });
    /* What is drawn where the dialog stands: whatever opened last in the root. */
    const order: Element[] = shown;
    (shadow as { elementFromPoint?: unknown }).elementFromPoint = () => order.filter((one) => one.isConnected && one.hasAttribute("open")).at(-1) ?? null;
    try {
      const answer = confirmActs(holder, { store: store(), principal: ANA, title: "Sheet", signal: new AbortController().signal, calls });
      const dialog = asked(shadow)!;
      expect(shadow.getElementById("graview-confirm-act")?.textContent).toContain("dialog[data-graview-confirm-act]");
      expect(shown).toEqual([dialog]);
      /* Something of the host's own opens over it, in the same root. */
      const cover = document.createElement("div");
      cover.setAttribute("open", "");
      order.push(cover as never);
      shadow.appendChild(cover);
      await vi.waitFor(() => expect(order).toEqual([dialog, cover, dialog]));
      cover.remove();
      cancel(shadow);
      await expect(answer).resolves.toBe(false);
    } finally {
      dialogs.showModal = was.show!;
      Element.prototype.matches = was.matches;
      for (const name of ["clientWidth", "clientHeight"]) delete (document.documentElement as unknown as Record<string, unknown>)[name];
    }
  });
});

describe("while the dialog stands", () => {
  it("the page is marked as asking, and not once it is answered", async () => {
    const holder = document.body.appendChild(document.createElement("div"));
    const answer = confirmActs(holder, { store: store(), principal: ANA, title: "Sheet", signal: new AbortController().signal, calls });
    expect(document.documentElement.getAttribute(ASKING)).toBe(asked()!.getAttribute("aria-labelledby")!.replace(/-title$/, ""));
    cancel();
    await answer;
    expect(document.documentElement.hasAttribute(ASKING)).toBe(false);
  });

  it("stays marked as asking while any dialog on it is unanswered", async () => {
    const [one, two] = [document.body.appendChild(document.createElement("div")), document.body.appendChild(document.createElement("div"))];
    const first = confirmActs(one, { store: store(), principal: ANA, title: "Sheet", signal: new AbortController().signal, calls });
    const second = confirmActs(two, { store: store(), principal: ANA, title: "Other", signal: new AbortController().signal, calls });
    const [them] = [[...document.querySelectorAll<HTMLDialogElement>("[data-graview-confirm-act]")]];
    expect(them).toHaveLength(2);
    them[1]!.querySelector<HTMLElement>("[data-cancel]")!.click();
    await second;
    expect(document.documentElement.hasAttribute(ASKING)).toBe(true);
    them[0]!.querySelector<HTMLElement>("[data-cancel]")!.click();
    await first;
    expect(document.documentElement.hasAttribute(ASKING)).toBe(false);
  });
});

describe("a press counted for a view", () => {
  const pressing = (isActive: boolean) => Object.defineProperty(navigator, "userActivation", { value: { isActive }, configurable: true });
  const ask = async (confirm: ReturnType<typeof confirmsWith>): Promise<string> => {
    const answer = confirm(calls, new AbortController().signal);
    for (let waited = 0; waited < 40 && !asked(); waited += 1) await Promise.race([answer, new Promise((on) => setTimeout(on, 10))]);
    if (asked()) cancel();
    const said = await answer;
    return typeof said === "object" ? said.refused : "no";
  };
  /* A press as the browser makes one, which a script cannot: handed to what listens on its way. */
  const trusted = (type: string, at: Node) => {
    const path: EventTarget[] = [];
    for (let one: Node | null = at; one; one = one.parentNode ?? (one as ShadowRoot).host ?? null) path.push(one);
    path.push(window);
    const event = { type, isTrusted: true, composedPath: () => path, stopPropagation: () => {}, preventDefault: () => {} };
    for (const one of listening) if (one.type === type && path.includes(one.target)) (typeof one.handler === "function" ? one.handler : one.handler.handleEvent).call(one.target, event as unknown as Event);
  };

  it("is counted in a frame for the view it was in", async () => {
    const clock = { now: 1_000_000 };
    const one = store();
    const holder = document.body.appendChild(document.createElement("div"));
    const frame = holder.appendChild(document.createElement("iframe"));
    const button = document.body.appendChild(document.createElement("button"));
    const confirm = confirmsWith(() => holder, { store: one, principal: ANA, view: "sheet", title: "Sheet" }, () => clock.now);
    for (let no = 0; no < 3; no += 1) {
      expect(await ask(confirm)).toBe("no");
      clock.now += 60_000;
    }
    /* A press on the page, and the keyboard in the frame. */
    trusted("pointerdown", button);
    pressing(true);
    frame.focus();
    expect(await ask(confirm)).toMatch(/once you press in it/);
    clock.now += 6_000;
    expect(await ask(confirm)).toBe("no");
  });

  it("is counted in a frame as soon as the view may ask again after a third no", async () => {
    const clock = { now: 1_000_000 };
    const one = store();
    const holder = document.body.appendChild(document.createElement("div"));
    const frame = holder.appendChild(document.createElement("iframe"));
    const confirm = confirmsWith(() => holder, { store: one, principal: ANA, view: "sheet", title: "Sheet" }, () => clock.now);
    for (let no = 0; no < 2; no += 1) {
      expect(await ask(confirm)).toBe("no");
      clock.now += 60_000;
    }
    /* The third no, said with a press in the dialog. */
    const answer = confirm(calls, new AbortController().signal);
    await vi.waitFor(() => expect(asked()).not.toBeNull());
    trusted("pointerdown", asked()!.querySelector("[data-cancel]")!);
    cancel();
    await answer;
    const waits = Number(/in (\d+) seconds/.exec(await ask(confirm))?.[1]);
    expect(waits).toBeGreaterThan(5);
    clock.now += waits * 1_000;
    pressing(true);
    frame.focus();
    expect(await ask(confirm)).toBe("no");
  });

  it("is heard from the mount on, so a view mounted again hears the press that makes it ask", async () => {
    const clock = { now: 1_000_000 };
    const one = store();
    const first = document.body.appendChild(document.createElement("div"));
    const before = confirmsWith(() => first, { store: one, principal: ANA, view: "sheet", title: "Sheet" }, () => clock.now);
    for (let no = 0; no < 3; no += 1) {
      expect(await ask(before)).toBe("no");
      clock.now += 60_000;
    }
    first.remove();
    /* Mounted again, in a new element: the person presses in it, and the press makes it ask. */
    const again = document.body.appendChild(document.createElement("div"));
    const after = confirmsWith(() => again, { store: one, principal: ANA, view: "sheet", title: "Sheet" }, () => clock.now);
    clock.now += 10;
    trusted("pointerdown", again);
    expect(await ask(after)).toBe("no");
  });
});

describe("a no", () => {
  it("holds every view on the page, of whichever app", async () => {
    const clock = { now: 1_000_000 };
    const [one, two] = [store(), store()];
    const [first, second] = [0, 1].map(() => document.body.appendChild(document.createElement("div")));
    const asks = confirmsWith(() => first!, { store: one, principal: ANA, view: "sheet", title: "Sheet" }, () => clock.now);
    const other = confirmsWith(() => second!, { store: two, principal: ANA, view: "board", title: "Board" }, () => clock.now);
    const answer = asks(calls, new AbortController().signal);
    await vi.waitFor(() => expect(asked()).not.toBeNull());
    cancel();
    await expect(answer).resolves.toBe(false);
    await expect(other(calls, new AbortController().signal)).resolves.toMatchObject({ refused: expect.stringMatching(/a view on this page a moment ago/) });
  });
});
