// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, declareInstallation, defineApp, defineNode, personaKind, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { mentionAt, mentionMatches } from "../../src/mention-picker.js";
import { agentWords } from "../../src/chat-message.js";
import { PagesApp } from "../../src/index.js";

/*
 * THE @ PICKER (Graview HQ feature:f-mention-any-marked-kind-and-act-as).
 * Typing `@` in a room's composer offers the people, the app's agents (its
 * personas) and each kind marked mentionable, grouped and badged by what
 * each is; the keyboard picks one and the field keeps it. An agent's post
 * is badged and says whose agent said it.
 */

const installation = declareInstallation({ roles: ["keeper"], admin: "keeper" });
const vendor = defineNode("vendor", { fields: z.object({ name: z.string().min(1) }), plural: "Vendors", mentionable: true, label: (node) => node.name });
const app = defineApp({ name: "household", schema: createSchema([vendor, personaKind(), ...installation.kinds]), mutations: [...installation.mutations] as never, rooms: { household: { title: "Household" } } });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["keeper"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora Park", roles: ["keeper"] };
const norasAgent: Principal = { kind: "agent", id: "agent:helper", name: "Claude Code", roles: ["keeper"], onBehalfOf: nora };

function open() {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    snapshot: {
      nodes: [
        { id: "user:sam", kind: "user", label: "Sam", email: "s@x.test", roles: ["keeper"], status: "active" },
        { id: "user:nora", kind: "user", label: "Nora Park", email: "n@x.test", roles: ["keeper"], status: "active" },
        { id: "persona:desk", kind: "persona", name: "Desk" },
        { id: "vendor:bloom", kind: "vendor", name: "Bloom & Co" },
      ] as never,
      edges: [{ id: "o", kind: "owner", from: "persona:desk", to: "user:nora" }] as never,
    },
  });
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
async function draw(store: Store<AnySchema>, who: Principal): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: who }} initialPath="/~rooms/household" />));
  for (let tries = 0; tries < 100 && !host.querySelector('[data-testid="composer-field"]'); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  return host;
}
async function type(field: HTMLTextAreaElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.setSelectionRange(text.length, text.length);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const key = (field: HTMLTextAreaElement, name: string) => act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
const offered = (page: HTMLElement) => [...page.querySelectorAll('[data-testid="mention-option"]')].map((one) => `${one.closest('[data-testid="mention-group"]')?.getAttribute("aria-label")}: ${one.firstElementChild?.textContent} (${one.querySelector('[data-testid="mention-badge"]')?.textContent})`);

describe("what an @ is", () => {
  it("is the @ just before the caret and the words after it, and matches a name by any of its words", () => {
    expect(mentionAt("hi @No", 6)).toEqual({ start: 3, query: "No" });
    expect(mentionAt("mail@sam", 8)).toBeUndefined();
    expect(mentionAt("@", 1)).toEqual({ start: 0, query: "" });
    const all = [{ id: "a", name: "Nora Park" }, { id: "b", name: "Sam" }];
    expect(mentionMatches(all, "pa").map((one) => one.id)).toEqual(["a"]);
  });
});

describe("the composer at an @", () => {
  it("offers the people and the agents and each marked kind, badged, and the keyboard names one", async () => {
    const page = await draw(open(), sam);
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    await type(field, "Ask @");
    expect(offered(page)).toEqual(["People: Sam (Person)", "People: Nora Park (Person)", "Agents: Desk (Agent)", "Vendors: Bloom & Co (Vendor)"]);
    expect(field.getAttribute("aria-activedescendant")).toBe(page.querySelector('[data-testid="mention-option"]')!.id);
    await type(field, "Ask @de");
    expect(offered(page)).toEqual(["Agents: Desk (Agent)"]);
    await key(field, "Enter");
    // The caret goes after the name on the next frame.
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect(field.value).toBe("Ask @Desk ");
    expect(field.selectionStart).toBe(10);
    expect(page.querySelector('[data-testid="mention-picker"]')).toBeNull();
    // Escape closes it, and Enter then sends rather than picks.
    await type(field, "Ask @Desk and @");
    await key(field, "Escape");
    expect(page.querySelector('[data-testid="mention-picker"]')).toBeNull();
    // A picked or closed @ shuts only that @: the next message beginning with one opens it again.
    await type(field, "");
    await type(field, "@");
    expect(offered(page)).toHaveLength(4);
    await key(field, "Enter");
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    await type(field, "");
    await type(field, "@");
    expect(offered(page)).toHaveLength(4);
    // An input method's Enter finishes its word and names no one.
    await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true })));
    expect(field.value).toBe("@");
  });

  it("badges an agent's post as an agent's, and says whose it is, as itself and as a persona", async () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "household", body: "On it." } }, { author: norasAgent });
    store.apply({ name: "graview:act-as", args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "post-message", args: { room: "household", body: "Soap is ordered.", as: "persona:desk" } }, { author: norasAgent });
    const page = await draw(store, sam);
    const heads = [...page.querySelectorAll('[data-testid="message"][data-first]')].map((one) => `${one.querySelector('[data-testid="message-author"]')?.textContent}${one.querySelector('[data-testid="message-agent-for"]')?.textContent} [${one.querySelector('[data-testid="message-agent-badge"]')?.textContent}]`);
    expect(heads).toEqual(["Claude Code, for Nora Park [Agent]", "Desk, for Nora Park [Agent]"]);
    expect(agentWords({ authorKind: "human" } as never)).toBeUndefined();
  });
});
