// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/**
 * A SLASH TYPED IN A FIELD STAYS IN THE FIELD, ON THE PAGES FACE TOO. The
 * face's own Find hears `/` from anywhere the keys are not writing, and it
 * asked `document.activeElement` whether they were: a worker view's field
 * sits in a shadow root, so the shadow host stood for it, and a guest's
 * field sits in a frame, so the `<iframe>` did. Neither looked like a
 * field, and the slash went to Find instead of the field.
 */
const item = defineNode("item", { fields: z.object({ label: z.string() }), plural: "Items" });
const schema = createSchema([item]);
const nina: Principal = { kind: "human", id: "nina", roles: ["keeper"] };

beforeAll(() => {
  // jsdom runs no frames: Find takes the keyboard on the next one.
  globalThis.requestAnimationFrame ??= ((run: FrameRequestCallback) => setTimeout(() => run(0), 0)) as unknown as typeof requestAnimationFrame;
});

let unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of unmounts) await unmount();
  unmounts = [];
  document.body.innerHTML = "";
});

async function face() {
  const store = new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [{ id: "i1", kind: "item", label: "Pay the deposit" }] as never, edges: [] } });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store, principal: nina }} initialPath="/" />));
  unmounts.push(() => act(async () => root.unmount()));
  const box = host.querySelector<HTMLInputElement>('input[type="search"][aria-label="Find anything"]')!;
  expect(box).not.toBeNull();
  return { host, box };
}

const press = async (at: EventTarget, init: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, composed: true, ...init });
  await act(async () => {
    at.dispatchEvent(event);
    await new Promise((settled) => setTimeout(settled, 40));
  });
  return event;
};

/** A field in an open shadow root inside the face, as a worker view draws one, focused. */
function fieldInAShadowRoot(within: Element): HTMLInputElement {
  const region = document.createElement("div");
  within.append(region);
  const shadow = region.attachShadow({ mode: "open" });
  const field = document.createElement("input");
  shadow.append(field);
  field.focus();
  return field;
}

describe("a slash typed in a field on the pages face", () => {
  it("is the field's when the field is in a shadow root, as a worker view draws it", async () => {
    const { host, box } = await face();
    const field = fieldInAShadowRoot(host.querySelector("main") ?? host);
    const slash = await press(field, { key: "/" });
    expect(slash.defaultPrevented, "Find took the slash").toBe(false);
    expect(document.activeElement).not.toBe(box);
  });

  it("is the frame's when a frame holds the keyboard", async () => {
    const { host, box } = await face();
    const frame = document.createElement("iframe");
    (host.querySelector("main") ?? host).append(frame);
    frame.focus();
    expect(document.activeElement).toBe(frame);
    const slash = await press(document.body, { key: "/" });
    expect(slash.defaultPrevented, "Find took the slash").toBe(false);
    expect(document.activeElement).not.toBe(box);
  });

  it("still opens Find when typed on nothing at all", async () => {
    const { box } = await face();
    const slash = await press(document.body, { key: "/" });
    expect(slash.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(box);
  });

  it("leaves ⌘K and Ctrl+K reaching Find from inside a field", async () => {
    const { host, box } = await face();
    for (const chord of [{ metaKey: true }, { ctrlKey: true }]) {
      const field = fieldInAShadowRoot(host.querySelector("main") ?? host);
      const pressed = await press(field, { key: "k", ...chord });
      expect(pressed.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(box);
    }
  });
});
