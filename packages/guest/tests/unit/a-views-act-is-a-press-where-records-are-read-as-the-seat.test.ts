// @vitest-environment jsdom
import { Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { allShown, confirmActs, CONFIRM_AFTER_MS } from "../../src/host/confirm-act.js";
import { confirmsWith, forgetPageAnswers } from "../../src/host/confirming.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { createOpenDrawing } from "../../src/host/open-draw.js";
import { boundsOfArg, createPressReader, holdBounds, judgePress } from "../../src/host/press.js";
import { createGuestHost } from "../../src/host/session.js";
import { judgeCodeAct, sightIsTotal } from "../../src/host/writes.js";
import type { GuestAnswer, HostMessage } from "../../src/protocol.js";

/**
 * A VIEW'S ACT IS A PRESS WHERE RECORDS ARE READ AS THE SEAT. An app that
 * links records of another app reads them as whoever is looking, so a view
 * there writes as it does in any app whose sight is not total: a script
 * view's act applies from a person's press, a frame view's once the person
 * confirms it in the host's dialog, and a slider runs over the range the
 * act's own argument declares.
 */
const doc = (linked: boolean) => ({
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
      fields: { title: { type: "string", required: true }, note: { type: "string" }, score: { type: "integer", min: 0, max: 10 }, due: { type: "date" } },
      ...(linked
        ? { edges: { person: { to: ["@nick/org/person"], cardinality: "one", description: "who runs it" } }, computed: { who: "person.name" } }
        : {}),
    },
  },
  acts: {
    "set-note": { title: "Set the note", on: "workshop", sets: { note: "$note" } },
    "set-score": { title: "Score it", on: "workshop", sets: { score: "$score" } },
    "set-due": { title: "Say when", on: "workshop", sets: { due: "$due" } },
  },
});
function storeOf(linked: boolean): Store<AnySchema> {
  const result = compileDocument(doc(linked));
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((one) => one.severity === "error")));
  const app = result.app as GraviewApp<AnySchema>;
  return new Store({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: { nodes: [{ id: "workshop:1", kind: "workshop", title: "Glazing" }], edges: [] } as never }) as unknown as Store<AnySchema>;
}
const ANA: Principal = { kind: "human", id: "person:ana", roles: ["hr"] };
const manifest: WorkerViewManifest = { name: "workshops", attach: "workshop", cardinality: "one", acts: ["set-note", "set-score", "set-due"] };
const NOTE = { id: "workshop:1", note: "Kiln booked" };

/* jsdom's dialog does not open modal: as a browser's does, by its attribute. */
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
});
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
const open = () => document.querySelector<HTMLElement>("[data-graview-confirm-act]");

describe("whether sight is total", () => {
  it("is so where every member reads every record, and not so where a kind links another app's records", () => {
    expect(sightIsTotal(storeOf(false))).toBe(true);
    expect(sightIsTotal(storeOf(true))).toBe(false);
  });
});

describe("a script view's act from its code", () => {
  it("applies where sight is total, and is press-only where a kind links another app's records", () => {
    expect(judgeCodeAct(storeOf(false), manifest, "set-note", NOTE)).toMatchObject({ ok: true });
    expect(judgeCodeAct(storeOf(true), manifest, "set-note", NOTE)).toMatchObject({ ok: false, reason: "press-only" });
  });
});

/** A frame's session, its host asking with the real dialog, and what the frame was answered. */
function frameOf(store: Store<AnySchema>, confirm: "dialog" | "none" = "dialog") {
  const answers: GuestAnswer[] = [];
  const holder = document.createElement("div");
  document.body.append(holder);
  const session = createGuestHost({
    store,
    principal: ANA,
    view: "price-sheet",
    nonce: "n",
    send: (message: HostMessage) => void (message.type === "answer" && answers.push(message)),
    ...(confirm === "dialog" ? { confirm: confirmsWith(() => holder, { store, principal: ANA, view: "price-sheet", title: "Price sheet" }) } : {}),
  });
  let id = 0;
  const ask = (name: string, args: unknown) => session.receive({ type: "act", nonce: "n", id: (id += 1), name, args });
  return { session, answers, ask, holder };
}
const noteOf = (store: Store<AnySchema>) => (store.graph.getNode("workshop:1") as unknown as { note?: string }).note;

describe("a frame view's act", () => {
  it("applies at once where sight is total, with nothing asked", () => {
    const store = storeOf(false);
    const frame = frameOf(store);
    frame.ask("set-note", NOTE);
    expect(frame.answers).toMatchObject([{ ok: true }]);
    expect(noteOf(store)).toBe("Kiln booked");
    expect(open()).toBeNull();
  });

  it("is shown to the person in the host's dialog first, the act and each value in words, and applies once they confirm", async () => {
    const store = storeOf(true);
    const frame = frameOf(store);
    frame.ask("set-note", NOTE);
    await vi.waitFor(() => expect(open()).not.toBeNull());
    expect(noteOf(store)).toBeUndefined();
    expect(frame.answers).toEqual([]);
    const dialog = open()!;
    expect(dialog.getAttribute("role")).toBe("alertdialog");
    expect(dialog.querySelector("h2")!.textContent).toBe("Set the note?");
    expect(dialog.textContent).toContain("Price sheet");
    const said = [...dialog.querySelectorAll("dd")].map((one) => one.textContent);
    expect(said).toContain("Kiln booked");
    expect(said).toContain("Glazing (workshop)");
    expect(document.activeElement).toBe(dialog.querySelector("[data-cancel]"));
    const confirm = dialog.querySelector<HTMLButtonElement>("[data-confirm]")!;
    confirm.click();
    expect(open(), "a press as it opens is no answer").not.toBeNull();
    await vi.waitFor(() => expect(confirm.getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
    confirm.click();
    await vi.waitFor(() => expect(frame.answers).toMatchObject([{ ok: true }]));
    expect(noteOf(store)).toBe("Kiln booked");
    expect(open()).toBeNull();
  });

  it("is declined by Cancel or Escape, answered so, and the view waits before it may ask again", async () => {
    const store = storeOf(true);
    const frame = frameOf(store);
    frame.ask("set-note", NOTE);
    await vi.waitFor(() => expect(open()).not.toBeNull());
    open()!.dispatchEvent(new Event("cancel", { cancelable: true }));
    await vi.waitFor(() => expect(frame.answers).toMatchObject([{ ok: false, reason: "declined" }]));
    frame.ask("set-note", NOTE);
    await vi.waitFor(() => expect(frame.answers).toHaveLength(2));
    expect(frame.answers[1]).toMatchObject({ ok: false, reason: "declined" });
    expect(open()).toBeNull();
    expect(noteOf(store)).toBeUndefined();
  });

  it("is refused unasked where the store would refuse it, where the page has no way to ask, and while another waits", async () => {
    const store = storeOf(true);
    const frame = frameOf(store);
    frame.ask("set-score", { id: "workshop:1", score: 99 });
    expect(frame.answers).toMatchObject([{ ok: false, reason: "failed" }]);
    const bare = frameOf(store, "none");
    bare.ask("set-note", NOTE);
    expect(bare.answers).toMatchObject([{ ok: false, reason: "press-only" }]);
    frame.ask("set-note", NOTE);
    frame.ask("set-note", NOTE);
    expect(frame.answers[1]).toMatchObject({ ok: false, reason: "rate-limited" });
    await vi.waitFor(() => expect(open()).not.toBeNull());
    frame.session.dispose();
    await turn();
    expect(open(), "the dialog goes with the view").toBeNull();
    expect(noteOf(store)).toBeUndefined();
  });
});

describe("the words of the dialog", () => {
  it("say what a font draws nothing for, and leave an emoji's own marks alone", () => {
    expect(allShown("a\u200bb\u202ec")).toBe("a[U+200B]b[U+202E]c");
    expect(allShown("two  spaces ")).toBe("two␣␣spaces␣");
    expect(allShown("👩‍💻 ok ❤️")).toBe("👩‍💻 ok ❤️");
    expect(allShown("plain words, one by one.")).toBe("plain words, one by one.");
  });

  it("say every call of several, and every value whole", async () => {
    const store = storeOf(true);
    const holder = document.createElement("div");
    document.body.append(holder);
    const leaving = new AbortController();
    const long = "x".repeat(400);
    const asked = confirmActs(holder, { store, principal: ANA, title: "Sheet", signal: leaving.signal, calls: [{ name: "set-note", args: { ...NOTE, note: long } }, { name: "set-score", args: { id: "workshop:1", score: 7 } }] });
    const dialog = open()!;
    expect(dialog.querySelector("h2")!.textContent).toBe("Make 2 changes?");
    expect([...dialog.querySelectorAll("h3")].map((one) => one.textContent)).toEqual(["1. Set the note", "2. Score it"]);
    const said = [...dialog.querySelectorAll("dd")].map((one) => one.textContent);
    expect(said).toContain(long);
    expect(said).toContain("7");
    expect(dialog.textContent).toContain("400 characters");
    leaving.abort();
    expect(await asked).toBe(false);
  });
});

/** A fieldset with one field and its act, as a view drew it, moved to `value` and pressed. */
function pressed(store: Store<AnySchema>, field: Readonly<Record<string, string>>, act: string, value: string, hold: boolean) {
  const scope = document.createElement("fieldset");
  scope.setAttribute("data-record", "workshop:1");
  const input = document.createElement("input");
  for (const [name, said] of Object.entries(field)) input.setAttribute(name, said);
  const button = document.createElement("button");
  button.setAttribute("data-act", act);
  scope.append(input, button);
  const root = document.createElement("div");
  root.append(scope);
  document.body.append(root);
  if (hold) holdBounds(root, store, manifest);
  const reader = createPressReader(() => true);
  input.value = value;
  const moved = new Event("input", { bubbles: true });
  input.dispatchEvent(moved);
  reader.heard(moved, input);
  const click = new MouseEvent("click", { bubbles: true });
  const press = reader.press(click, button, root);
  return { input, judged: judgePress(store, ANA, manifest, new Set(["workshop:1"]), press!) };
}

describe("a slider, a number and a date", () => {
  const VIEWS = { name: "score", type: "range", min: "1", max: "5", step: "1" };

  it("run over the range the act's argument declares, where sight is not total", () => {
    const { input, judged } = pressed(storeOf(true), VIEWS, "set-score", "4", true);
    expect([input.min, input.max, input.step]).toEqual(["0", "10", "1"]);
    expect(judged).toMatchObject({ ok: true, args: { score: 4 } });
  });

  it("keep the view's own range where sight is total", () => {
    const { input, judged } = pressed(storeOf(false), { ...VIEWS, min: "2", max: "6", step: "1" }, "set-score", "4", true);
    expect([input.min, input.max]).toEqual(["2", "6"]);
    expect(judged).toMatchObject({ ok: true });
  });

  it("refuse a press whose field was moved within any other", () => {
    const { judged } = pressed(storeOf(true), VIEWS, "set-score", "3", false);
    expect(judged).toMatchObject({ ok: false, reason: "untyped" });
    const day = pressed(storeOf(true), { name: "due", type: "date", min: "2031-05-01", max: "2031-05-31" }, "set-due", "2031-05-06", false);
    expect(day.judged).toMatchObject({ ok: false, reason: "untyped" });
  });

  it("take today as a date's bound", () => {
    const store = storeOf(true);
    const today = store.today() ?? new Date().toISOString().slice(0, 10);
    const { input, judged } = pressed(store, { name: "due", type: "date", min: today }, "set-due", today, true);
    expect(input.min).toBe(today);
    expect(judged).toMatchObject({ ok: true });
  });

  it("have the browser's own where the argument declares none", () => {
    expect(boundsOfArg(undefined, "range")).toEqual({ min: "0", max: "100", step: "1" });
    expect(boundsOfArg(undefined, "number")).toEqual({ step: "any" });
    expect(boundsOfArg(undefined, "date")).toEqual({});
  });
});

describe("a field the view fills", () => {
  it("is the view's, whatever its type", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const reader = createPressReader(() => true);
    const drawing = createOpenDrawing(shadow, { origin: "null", send: () => {}, onFieldSet: (field) => reader.filled(field) });
    const input = { id: "i", type: 1, element: "input", attributes: { name: "note", type: "checkbox", value: "Drawn" }, children: [] };
    const button = { id: "b", type: 1, element: "button", attributes: { "data-act": "set-note" }, children: [] };
    drawing.apply([[0, "~", { id: "f", type: 1, element: "fieldset", attributes: { "data-record": "workshop:1" }, children: [input, button] }, 0]]);
    drawing.apply([[3, "i", "type", "text", 2]]);
    const field = shadow.querySelector("input")!;
    expect(field.type).toBe("text");
    field.value += "!";
    const typed = new Event("input");
    reader.heard(typed, field);
    const press = reader.press(new MouseEvent("click"), shadow.querySelector("button")!, shadow.querySelector("fieldset")!.parentElement ?? shadow.querySelector("fieldset")!);
    expect(judgePress(storeOf(true), ANA, manifest, new Set(["workshop:1"]), press!)).toMatchObject({ ok: false, reason: "untyped" });
  });
});

describe("a slider", () => {
  it("has its act and number shown to the person first, where sight is not total", () => {
    const slid = { name: "score", type: "range" };
    expect(pressed(storeOf(true), slid, "set-score", "4", true).judged).toMatchObject({ ok: true, ask: true, args: { score: 4 } });
    expect(pressed(storeOf(false), slid, "set-score", "4", true).judged).not.toHaveProperty("ask");
    expect(pressed(storeOf(true), { ...slid, type: "number" }, "set-score", "4", true).judged).not.toHaveProperty("ask");
  });

  it("applies once they say so, and not where they say no", async () => {
    const store = storeOf(true);
    const said = { yes: false, calls: [] as unknown[] };
    const host = createGuestHost({ store, principal: ANA, view: "workshops", nonce: "n", send: () => {}, confirm: async (calls, _signal, press) => (said.calls.push([calls, press]), said.yes) });
    const judged = { ok: true as const, ask: true as const, name: "set-score", args: { id: "workshop:1", score: 4 } };
    await expect(host.asked(judged)).resolves.toMatchObject({ ok: false, reason: "declined" });
    expect(store.graph.getNode("workshop:1")).not.toHaveProperty("score");
    said.yes = true;
    await expect(host.asked(judged)).resolves.toMatchObject({ ok: true });
    expect(store.graph.getNode("workshop:1")).toMatchObject({ score: 4 });
    expect(said.calls[0]).toEqual([[{ name: "set-score", args: { id: "workshop:1", score: 4 } }], true]);
    host.dispose();
  });

  it("with one end declared runs on from it", () => {
    const of = (schema: unknown) => boundsOfArg(schema, "range");
    expect(of(z.number().int().min(1900))).toEqual({ min: "1900", max: "2000", step: "1" });
    expect(of(z.number().int().min(200))).toEqual({ min: "200", max: "300", step: "1" });
    expect(of(z.number().int().max(-5))).toEqual({ min: "-105", max: "-5", step: "1" });
    expect(of(z.number().max(50))).toMatchObject({ min: "0", max: "50" });
    expect(of(z.number().int().min(20))).toEqual({ min: "20", max: "100", step: "1" });
    expect(of(z.number().int().gt(200).lt(210))).toEqual({ min: "201", max: "209", step: "1" });
  });
});

describe("while the person is asked", () => {
  it("no view moves where the page stands, and each does once they have answered", async () => {
    const moves = { navigate: 0, full: 0, deck: 0, leave: 0 };
    const answer: { give?: (yes: boolean) => void } = {};
    const make = (view: string) =>
      createGuestHost({
        store: storeOf(true), principal: ANA, view, nonce: "n", send: () => {},
        confirm: () => new Promise<boolean>((resolve) => (answer.give = resolve)),
        onNavigate: () => (moves.navigate += 1), onFullScreen: () => (moves.full += 1), onDeck: () => (moves.deck += 1), onLeave: () => (moves.leave += 1),
      });
    const host = make("workshops");
    const ask = () => {
      for (const message of [{ type: "navigate", to: "workshop:1" }, { type: "full-screen" }, { type: "deck", presenting: true }, { type: "leave" }]) host.receive({ nonce: "n", ...message });
    };
    host.receive({ type: "act", nonce: "n", id: 1, name: "set-note", args: NOTE });
    ask();
    expect(moves).toEqual({ navigate: 0, full: 0, deck: 0, leave: 0 });
    answer.give!(false);
    await turn();
    ask();
    expect(moves).toEqual({ navigate: 1, full: 1, deck: 1, leave: 1 });
    host.dispose();
  });
});

describe("the dialog on a page that shows other things", () => {
  const asks = (holder: HTMLElement, signal = new AbortController().signal) => confirmActs(holder, { store: storeOf(true), principal: ANA, title: "Sheet", signal, calls: [{ name: "set-note", args: NOTE }] });
  /* What is drawn where it stands, as a browser answers: the dialog opened last. */
  const laidOut = () => {
    const order: Element[] = [];
    const was = { show: dialogs.showModal, matches: Element.prototype.matches };
    dialogs.showModal = function (this: HTMLDialogElement) {
      order.push(this);
      this.setAttribute("open", "");
    };
    Element.prototype.matches = function (this: Element, said: string) {
      return said === ":modal" ? this.hasAttribute("open") : was.matches.call(this, said);
    };
    const measure = (name: "clientWidth" | "clientHeight", size: number) => Object.defineProperty(document.documentElement, name, { value: size, configurable: true });
    measure("clientWidth", 1_000);
    measure("clientHeight", 800);
    (document as { elementFromPoint?: unknown }).elementFromPoint = () => order.filter((one) => one.isConnected && one.hasAttribute("open")).at(-1) ?? null;
    return () => {
      dialogs.showModal = was.show!;
      Element.prototype.matches = was.matches;
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
      for (const name of ["clientWidth", "clientHeight"]) delete (document.documentElement as unknown as Record<string, unknown>)[name];
    };
  };

  it("is what the person sees and presses until they answer", async () => {
    const back = laidOut();
    try {
      const deck = document.createElement("dialog");
      const holder = document.createElement("div");
      deck.append(holder);
      document.body.append(deck);
      deck.showModal();
      const said = vi.fn();
      void asks(holder).then(said);
      const confirm = () => open()!.querySelector<HTMLElement>("[data-confirm]")!;
      await vi.waitFor(() => expect(confirm().getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
      deck.close();
      deck.showModal();
      confirm().click();
      await turn();
      expect(said).not.toHaveBeenCalled();
      expect((document as unknown as { elementFromPoint(): Element }).elementFromPoint()).toBe(open());
      expect(confirm().getAttribute("aria-disabled")).toBe("true");
      await vi.waitFor(() => expect(confirm().getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
      confirm().click();
      await turn();
      expect(said).toHaveBeenCalledWith(true);
    } finally {
      back();
    }
  });

  it.each([
    ["drawn larger than its window", { x: 700, y: 500 }],
    ["drawn so large that none of it is measured in sight", { x: 4_000, y: 3_000 }],
  ])("takes the person's yes on a page %s, and only where it is what they press", async (_said, at) => {
    const back = laidOut();
    const [width, height] = [window.innerWidth, window.innerHeight];
    const boxOf = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(at.x, at.y, 0, 0));
    Object.assign(window, { innerWidth: 300, innerHeight: 200 });
    const other = document.body.appendChild(document.createElement("div"));
    const drawnThere = document.elementFromPoint.bind(document);
    try {
      const said = vi.fn();
      void asks(document.body.appendChild(document.createElement("div"))).then(said);
      const confirm = () => open()!.querySelector<HTMLElement>("[data-confirm]")!;
      const ready = () => vi.waitFor(() => expect(confirm().getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
      const press = () => confirm().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX: at.x, clientY: at.y }));
      await ready();
      for (let moved = 0; moved < 8; moved += 1) document.dispatchEvent(new Event("fullscreenchange"));
      expect(open()).not.toBeNull();
      document.elementFromPoint = () => other;
      press();
      document.elementFromPoint = drawnThere;
      await turn();
      expect(said).not.toHaveBeenCalled();
      await ready();
      press();
      await turn();
      expect(said).toHaveBeenCalledWith(true);
    } finally {
      boxOf.mockRestore();
      Object.assign(window, { innerWidth: width, innerHeight: height });
      back();
    }
  });

  it("is answered no once the deck it is asked in closes, or its place in the page goes", async () => {
    const deck = document.createElement("dialog");
    const holder = document.createElement("div");
    deck.append(holder);
    document.body.append(deck);
    deck.showModal();
    const one = asks(holder);
    deck.close();
    await expect(one).resolves.toBe(false);
    expect(open()).toBeNull();
    const two = asks(document.body.appendChild(document.createElement("div")));
    open()!.parentElement!.remove();
    await expect(two).resolves.toBe(false);
  });

  it("is never put to the person longer than could be read: it is refused, and said so", async () => {
    const holder = document.body.appendChild(document.createElement("div"));
    const confirm = confirmsWith(() => holder, { store: storeOf(true), principal: ANA, view: "sheet", title: "Sheet" });
    const long = [{ name: "set-note", args: { ...NOTE, note: "a".repeat(200_001) } }];
    await expect(confirm(long, new AbortController().signal, true)).resolves.toMatchObject({ refused: expect.stringMatching(/too long/) });
    expect(open()).toBeNull();
  });

  it("left unanswered is a no, and the view waits as after any other", async () => {
    const store = storeOf(true);
    const holder = document.body.appendChild(document.createElement("div"));
    const confirm = confirmsWith(() => holder, { store, principal: ANA, view: "sheet", title: "Sheet" }, () => 1_000);
    const leaving = new AbortController();
    const calls = [{ name: "set-note", args: NOTE }];
    const one = confirm(calls, leaving.signal);
    await vi.waitFor(() => expect(open()).not.toBeNull());
    leaving.abort();
    await expect(one).resolves.toBe(false);
    await expect(confirm(calls, new AbortController().signal)).resolves.toMatchObject({ refused: expect.stringMatching(/a moment ago/) });
    // A change they have just pressed for is put to them at once.
    void confirm(calls, new AbortController().signal, true);
    await vi.waitFor(() => expect(open()).not.toBeNull());
    open()!.querySelector<HTMLElement>("[data-cancel]")!.click();
  });
});

describe("after a no", () => {
  const calls = [{ name: "set-note", args: NOTE }];
  const page = () => {
    const store = storeOf(true);
    const clock = { now: 1_000_000 };
    const view = (name: string) => {
      const holder = document.body.appendChild(document.createElement("div"));
      const frame = holder.appendChild(document.createElement("iframe"));
      const confirm = confirmsWith(() => holder, { store, principal: ANA, view: name, title: name }, () => clock.now);
      /* Asked: what it was refused for, or the no the person gave. */
      const ask = async (): Promise<string> => {
        const answer = confirm(calls, new AbortController().signal);
        for (let waited = 0; waited < 40 && !open(); waited += 1) await Promise.race([answer, new Promise((on) => setTimeout(on, 10))]);
        open()?.querySelector<HTMLElement>("[data-cancel]")!.click();
        const said = await answer;
        return typeof said === "object" ? said.refused : "no";
      };
      return { ask, frame };
    };
    return { clock, view };
  };
  const pressing = (isActive: boolean) => Object.defineProperty(navigator, "userActivation", { value: { isActive }, configurable: true });
  afterEach(() => void delete (navigator as unknown as Record<string, unknown>)["userActivation"]);

  it("every view on the page waits, longer after each, so ten of them ask no more than one does", async () => {
    const { clock, view } = page();
    const views = Array.from({ length: 10 }, (_one, at) => view(`view-${at}`));
    expect(await views[0]!.ask()).toBe("no");
    expect(await views[1]!.ask()).toMatch(/a moment ago/);
    let asked = 1;
    for (let second = 1; second <= 60; second += 1) {
      clock.now += 1_000;
      for (const one of views) if ((await one.ask()) === "no") asked += 1;
    }
    expect(asked).toBeLessThanOrEqual(6);
  }, 120_000);

  it("given three times, a view asks again once the person presses in it, once for each press", async () => {
    const { clock, view } = page();
    const [sheet, other] = [view("sheet"), view("other")];
    for (let no = 0; no < 3; no += 1) {
      expect(await sheet.ask()).toBe("no");
      clock.now += 60_000;
    }
    expect(await sheet.ask()).toMatch(/once you press in it/);
    /* A press elsewhere is not one in it. */
    pressing(true);
    other.frame.focus();
    expect(await sheet.ask()).toMatch(/once you press in it/);
    /* Nor is one while another frame stands on the page, which may be where it was: and the person is told what will let it ask. */
    other.frame.getClientRects = () => (other.frame.style.display === "none" ? [] : [new DOMRect(0, 0, 10, 10)]) as unknown as DOMRectList;
    sheet.frame.focus();
    const held = await sheet.ask();
    expect(held).toBe("You said no to this view 3 times. It asks again once you reload the page.");
    other.frame.style.display = "none";
    expect(await sheet.ask()).toBe("no");
    pressing(false);
    clock.now += 60_000;
    expect(await sheet.ask()).toMatch(/once you press in it/);
    /* And another view is asked of as it was. */
    expect(await other.ask()).toBe("no");
  }, 30_000);
});

describe("a type the view says again", () => {
  it("leaves what the person typed theirs, as another box for the same words does", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const shadow = host.attachShadow({ mode: "open" });
    const set: Element[] = [];
    const drawing = createOpenDrawing(shadow, { origin: "null", send: () => {}, onFieldSet: (field) => set.push(field) });
    drawing.apply([[0, "~", { id: "i", type: 1, element: "input", attributes: { name: "note", type: "password" }, children: [] }, 0]]);
    shadow.querySelector("input")!.value = "typed";
    set.length = 0;
    drawing.apply([[3, "i", "type", "password", 2]]);
    drawing.apply([[3, "i", "type", "text", 2]]);
    expect(set).toEqual([]);
    drawing.apply([[3, "i", "type", "range", 2]]);
    expect(set).toHaveLength(1);
  });
});

describe("a dialog with more than it shows", () => {
  it("takes a yes once the last value has been in sight and nothing is being pressed", async () => {
    const holder = document.createElement("div");
    document.body.append(holder);
    const leaving = new AbortController();
    void confirmActs(holder, { store: storeOf(true), principal: ANA, title: "Sheet", signal: leaving.signal, calls: [{ name: "set-note", args: NOTE }] });
    const acts = open()!.querySelector<HTMLElement>("[data-acts]")!;
    const confirm = open()!.querySelector<HTMLElement>("[data-confirm]")!;
    const pressing = setInterval(() => open()?.dispatchEvent(new Event("pointerdown")), CONFIRM_AFTER_MS / 6);
    await new Promise((resolve) => setTimeout(resolve, CONFIRM_AFTER_MS * 2));
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    clearInterval(pressing);
    await vi.waitFor(() => expect(confirm.getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
    leaving.abort();
    const again = new AbortController();
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 500 });
    try {
      void confirmActs(holder, { store: storeOf(true), principal: ANA, title: "Sheet", signal: again.signal, calls: [{ name: "set-note", args: NOTE }] });
      await new Promise((resolve) => setTimeout(resolve, CONFIRM_AFTER_MS * 1.5));
      const next = open()!;
      expect(next.querySelector("[data-confirm]")!.getAttribute("aria-disabled")).toBe("true");
      expect(next.querySelector("[data-more]")!.textContent).toMatch(/scroll to the end/);
      next.querySelector("[data-acts]")!.scrollTop = 500;
      next.querySelector("[data-acts]")!.dispatchEvent(new Event("scroll"));
      expect(next.querySelector("[data-confirm]")!.getAttribute("aria-disabled")).toBe("false");
    } finally {
      delete (HTMLElement.prototype as { scrollHeight?: unknown }).scrollHeight;
      again.abort();
    }
    expect(acts.isConnected).toBe(false);
  });
});
