// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { FindBox, keysAreWriting, registerDefaultViews } from "../../src/index.js";

/**
 * A SLASH TYPED IN A FIELD STAYS IN THE FIELD. `/` goes to Find only when
 * the keys are writing nowhere, and the guard asked `document.activeElement`
 * where they were. A worker view draws in a shadow root, so a field in it
 * leaves the shadow host as the active element, and a guest's frame leaves
 * the `<iframe>`: neither looked like a field, and a person typing a date
 * ("12/4") or a path in a view's field was sent to Find at the slash. The
 * guard now reads where the key was typed from the event's composed path,
 * and a frame holding the keyboard counts as writing.
 */
const talk = defineNode("talk", { fields: z.object({ label: z.string() }), plural: "Talks" });
const schema = createSchema([talk]);

let unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of unmounts) await unmount();
  unmounts = [];
  document.body.innerHTML = "";
});

async function drawn() {
  const store = new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [{ id: "t1", kind: "talk", label: "Pay the deposit" }] as never, edges: [] } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(() => {
    root.render(
      <GraviewProvider store={store} views={registerDefaultViews(schema, createViews(schema))} initialView={EMPTY_VIEW}>
        <FindBox />
      </GraviewProvider>,
    );
  });
  unmounts.push(() => act(async () => root.unmount()));
  const box = host.querySelector<HTMLInputElement>('[data-testid="find-box"]')!;
  return { host, box };
}

/** A field in an open shadow root, as a worker view draws one, focused. */
function fieldInAShadowRoot(): HTMLInputElement {
  const region = document.createElement("div");
  document.body.append(region);
  const shadow = region.attachShadow({ mode: "open" });
  const field = document.createElement("input");
  shadow.append(field);
  field.focus();
  return field;
}

const press = (at: EventTarget, init: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, composed: true, ...init });
  act(() => void at.dispatchEvent(event));
  return event;
};

describe("a slash typed in a field stays in the field", () => {
  it("is the field's when the field is in a shadow root, as a worker view draws it", async () => {
    const { box } = await drawn();
    const field = fieldInAShadowRoot();
    expect(document.activeElement, "the shadow host stands for the field outside its root").not.toBe(field);
    const slash = press(field, { key: "/" });
    expect(slash.defaultPrevented, "Find took the slash").toBe(false);
    expect(document.activeElement).not.toBe(box);
  });

  it("is the frame's when a frame holds the keyboard", async () => {
    await drawn();
    const frame = document.createElement("iframe");
    document.body.append(frame);
    frame.focus();
    expect(document.activeElement).toBe(frame);
    const slash = press(document.body, { key: "/" });
    expect(slash.defaultPrevented, "Find took the slash").toBe(false);
    expect(document.activeElement).toBe(frame);
  });

  it("still opens Find when typed on nothing at all", async () => {
    const { box } = await drawn();
    const slash = press(document.body, { key: "/" });
    expect(slash.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(box);
  });

  it("leaves ⌘K and Ctrl+K reaching Find from inside a field", async () => {
    const { box } = await drawn();
    for (const chord of [{ metaKey: true }, { ctrlKey: true }]) {
      const field = fieldInAShadowRoot();
      const pressed = press(field, { key: "k", ...chord });
      expect(pressed.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(box);
    }
  });
});

describe("whether the keys are writing", () => {
  /** Whether the keys are writing, as a listener on the document reads it while the key is heard (a path is empty once it has been). */
  const writingAt = (at: EventTarget) => {
    let writing: boolean | undefined;
    const hear = (event: Event) => void (writing = keysAreWriting(event));
    document.addEventListener("keydown", hear);
    at.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true, composed: true }));
    document.removeEventListener("keydown", hear);
    return writing;
  };

  it("reads a field, a text area, a choice and an editable region along the composed path", () => {
    const region = document.createElement("div");
    document.body.append(region);
    const shadow = region.attachShadow({ mode: "open" });
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    const inside = document.createElement("span");
    editable.append(inside);
    shadow.append(document.createElement("textarea"), document.createElement("select"), editable);
    for (const at of [shadow.querySelector("textarea")!, shadow.querySelector("select")!, inside]) expect(writingAt(at), at.localName).toBe(true);
  });

  it("reads nothing written on a button or on nothing", () => {
    const button = document.createElement("button");
    document.body.append(button);
    expect(writingAt(button)).toBe(false);
    expect(writingAt(document.body)).toBe(false);
  });

  it("reads an editable region switched off as not writing", () => {
    const region = document.createElement("div");
    region.setAttribute("contenteditable", "false");
    document.body.append(region);
    expect(writingAt(region)).toBe(false);
  });
});
