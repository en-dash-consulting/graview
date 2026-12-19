// @vitest-environment jsdom
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { allShown, confirmActs, CONFIRM_AFTER_MS } from "../../src/host/confirm-act.js";
import { confirmsWith } from "../../src/host/confirming.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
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
  name: "Leavers",
  roles: ["hr"],
  policy: { grants: [{ roles: ["hr"], mutations: "*" }] },
  kinds: {
    departure: {
      noun: "departure",
      plural: "departures",
      label: "{title}",
      fields: { title: { type: "string", required: true }, note: { type: "string" }, score: { type: "integer", min: 0, max: 10 }, due: { type: "date" } },
      ...(linked
        ? { edges: { person: { to: ["@nick/org/person"], cardinality: "one", description: "who is leaving" } }, computed: { who: "person.name" } }
        : {}),
    },
  },
  acts: {
    "set-note": { title: "Set the note", on: "departure", sets: { note: "$note" } },
    "set-score": { title: "Score it", on: "departure", sets: { score: "$score" } },
    "set-due": { title: "Say when", on: "departure", sets: { due: "$due" } },
  },
});
function storeOf(linked: boolean): Store<AnySchema> {
  const result = compileDocument(doc(linked));
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((one) => one.severity === "error")));
  const app = result.app as GraviewApp<AnySchema>;
  return new Store({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: { nodes: [{ id: "departure:1", kind: "departure", title: "Ana" }], edges: [] } as never }) as unknown as Store<AnySchema>;
}
const ANA: Principal = { kind: "human", id: "person:ana", roles: ["hr"] };
const manifest: WorkerViewManifest = { name: "leavers", attach: "departure", cardinality: "one", acts: ["set-note", "set-score", "set-due"] };
const NOTE = { id: "departure:1", note: "Handover booked" };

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
    ...(confirm === "dialog" ? { confirm: confirmsWith(() => holder, { store, principal: ANA, title: "Price sheet" }) } : {}),
  });
  let id = 0;
  const ask = (name: string, args: unknown) => session.receive({ type: "act", nonce: "n", id: (id += 1), name, args });
  return { session, answers, ask, holder };
}
const noteOf = (store: Store<AnySchema>) => (store.graph.getNode("departure:1") as unknown as { note?: string }).note;

describe("a frame view's act", () => {
  it("applies at once where sight is total, with nothing asked", () => {
    const store = storeOf(false);
    const frame = frameOf(store);
    frame.ask("set-note", NOTE);
    expect(frame.answers).toMatchObject([{ ok: true }]);
    expect(noteOf(store)).toBe("Handover booked");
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
    expect(said).toContain("Handover booked");
    expect(said).toContain("Ana (departure)");
    expect(document.activeElement).toBe(dialog.querySelector("[data-cancel]"));
    const confirm = dialog.querySelector<HTMLButtonElement>("[data-confirm]")!;
    confirm.click();
    expect(open(), "a press as it opens is no answer").not.toBeNull();
    await vi.waitFor(() => expect(confirm.getAttribute("aria-disabled")).toBe("false"), { timeout: CONFIRM_AFTER_MS * 5 });
    confirm.click();
    await vi.waitFor(() => expect(frame.answers).toMatchObject([{ ok: true }]));
    expect(noteOf(store)).toBe("Handover booked");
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
    frame.ask("set-score", { id: "departure:1", score: 99 });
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
    const asked = confirmActs(holder, { store, principal: ANA, title: "Sheet", signal: leaving.signal, calls: [{ name: "set-note", args: { ...NOTE, note: long } }, { name: "set-score", args: { id: "departure:1", score: 7 } }] });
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
  scope.setAttribute("data-record", "departure:1");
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
  return { input, judged: judgePress(store, manifest, new Set(["departure:1"]), press!) };
}

describe("a slider, a number and a date", () => {
  const VIEWS = { name: "score", type: "range", min: "7", max: "7.5", step: "0.1" };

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
    const { judged } = pressed(storeOf(true), VIEWS, "set-score", "7", false);
    expect(judged).toMatchObject({ ok: false, reason: "untyped" });
    const day = pressed(storeOf(true), { name: "due", type: "date", min: "2031-05-06", max: "2031-05-06" }, "set-due", "2031-05-06", false);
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
    expect(boundsOfArg(undefined, "range")).toEqual({ step: "1" });
    expect(boundsOfArg(undefined, "number")).toEqual({ step: "any" });
    expect(boundsOfArg(undefined, "date")).toEqual({});
  });
});
