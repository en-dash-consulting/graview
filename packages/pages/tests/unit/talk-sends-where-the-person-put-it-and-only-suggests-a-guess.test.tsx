// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type IntentGuesser, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { MemoryRouter } from "react-router";
import type { PageContext } from "../../src/page-context.js";
import { createTalkDock } from "../../src/talk-door.js";
import { TalkPanel } from "../../src/talk-panel.js";

/*
 * TALK SENDS WHERE THE PERSON PUT IT, AND ONLY SUGGESTS A GUESS (Graview HQ
 * feature:f-talk-composer-way-stays). The way pressed in Talk's composer is
 * chosen, never guessed: the open conversation's own, else the way this
 * person last sent by in this app, else the first this seat may use. Typing
 * never moves it. What the words sound like — the app's guess or the
 * host's (`intentGuesser`) — is offered in one quiet line, and one tap
 * takes it. A way this seat cannot use is not drawn at all.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { household: { title: "Household" } },
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora", roles: ["member", "keeper"] };
const stranger: Principal = { kind: "visitor", id: "v-1", visitorKey: "v-1" };

function open() {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-04T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }, { id: "p-sam", kind: "person", label: "Sam" }, { id: "p-nora", kind: "person", label: "Nora" }], edges: [] } as never,
    talk: { visitors: "limited" },
  });
}

let root: Root | null = null;
let host: HTMLElement | null = null;
beforeEach(() => localStorage.clear());
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
};
async function openTalk(store: Store<AnySchema>, principal: Principal, intentGuesser?: IntentGuesser): Promise<void> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // The panel as the face docks it, opened from the bar: drawn here alone, beside no face.
  const dock = createTalkDock();
  dock.open();
  const context = { store, principal, ...(intentGuesser ? { intentGuesser } : {}) } as PageContext<AnySchema>;
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={["/tasks"]}>
        <TalkPanel context={context} dock={dock} />
      </MemoryRouter>,
    ),
  );
  await settle();
}
async function closeTalk(): Promise<void> {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
}
const press = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => (el as HTMLElement).click());
  await settle();
};
/** Words typed into the composer a word at a time, the way is read after each (and empty words clear the field). */
async function type(words: string, { wait = true }: { readonly wait?: boolean } = {}) {
  const field = document.querySelector<HTMLTextAreaElement>('[data-testid="talk-field"]')!;
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  const parts = words.split(" ");
  for (let at = 1; at <= parts.length; at++) {
    await act(async () => {
      set.call(field, parts.slice(0, at).join(" "));
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    pressedAsTyped.push(pressed());
  }
  if (wait) await settle();
}
let pressedAsTyped: (string | undefined)[] = [];
beforeEach(() => (pressedAsTyped = []));
const pressed = () => document.querySelector('[data-testid^="talk-way-"][aria-pressed="true"]')?.getAttribute("data-testid")?.replace("talk-way-", "");
const offered = () => document.querySelector('[data-testid="talk-suggest"]');
const sendIt = async () => {
  const field = document.querySelector<HTMLTextAreaElement>('[data-testid="talk-field"]')!;
  await act(async () => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  await settle();
};
const messages = (store: Store<AnySchema>) => store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly room: string; readonly body: string; readonly intent?: string }[];

describe("the way pressed in Talk's composer", { timeout: 30_000 }, () => {
  it("is never moved by typing: words that sound like a report, a question or a request leave it where it was", async () => {
    await openTalk(open(), sam);
    expect(pressed()).toBe("people");
    for (const words of ["This button does nothing", "How many tasks are due today?", "Please add a field for the plate"]) {
      await type(words);
      expect(pressed()).toBe("people");
      await type("", { wait: false });
    }
    expect(pressedAsTyped.every((one) => one === "people")).toBe(true);
  });

  it("is not moved by the host's guess either, however late it answers", async () => {
    const guesser: IntentGuesser = async () => "request" as const;
    await openTalk(open(), sam, guesser);
    await type("Nice find");
    await settle();
    expect(pressed()).toBe("people");
  });

  it("opens on the way this person last sent by in this app, and not on another person's", async () => {
    const store = open();
    await openTalk(store, sam);
    await press(document.querySelector('[data-testid="talk-way-owners"]'));
    await type("The van needs a plate number");
    await sendIt();
    expect(messages(store).find((one) => one.body === "The van needs a plate number")?.room).toBe("owners");
    await closeTalk();
    await openTalk(store, sam);
    expect(pressed()).toBe("owners");
    await closeTalk();
    // Nora has sent nothing here: the first way a member may use.
    await openTalk(store, nora);
    expect(pressed()).toBe("people");
  });

  it("is the open conversation's own", async () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "household", body: "Bins go out tonight." } }, { author: nora });
    await openTalk(store, sam);
    await press(document.querySelector('[data-testid="talk-way-owners"]'));
    await press(document.querySelector('[data-testid="talk-conversation"][data-key="household"]'));
    expect(pressed()).toBe("people");
  });

  it("opens a new message on the way a reply in a conversation was last sent by (HQ f-talk-reply-remembers-the-way)", async () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "household", body: "Bins go out tonight." } }, { author: nora });
    await openTalk(store, sam);
    // A new message to the owners: the way kept is theirs.
    await press(document.querySelector('[data-testid="talk-way-owners"]'));
    await type("The van needs a plate number");
    await sendIt();
    await closeTalk();
    await openTalk(store, sam);
    expect(pressed()).toBe("owners");
    // Then a reply in the household's conversation, by its own way.
    await press(document.querySelector('[data-testid="talk-conversation"][data-key="household"]'));
    expect(pressed()).toBe("people");
    pressedAsTyped = [];
    await type("I will take them out");
    await sendIt();
    expect(messages(store).find((one) => one.body === "I will take them out")?.room).toBe("household");
    expect(pressedAsTyped.every((one) => one === "people")).toBe(true);
    await closeTalk();
    // The next new message opens on the way that reply went.
    await openTalk(store, sam);
    expect(pressed()).toBe("people");
  });

  it("is the owners for a visitor, the one way a visitor may use", async () => {
    await openTalk(open(), stranger);
    expect(pressed()).toBe("owners");
  });
});

describe("the guess, as a suggestion", { timeout: 30_000 }, () => {
  it("offers a way that differs in one quiet line, and one tap takes it", async () => {
    const store = open();
    await openTalk(store, sam);
    await type("This button does nothing");
    expect(offered()?.textContent).toBe("Sounds like a problem report. Send it to the owners instead?");
    expect(offered()?.getAttribute("data-way")).toBe("owners");
    await press(document.querySelector('[data-testid="talk-suggest-take"]'));
    expect(pressed()).toBe("owners");
    expect(offered()).toBeNull();
    expect(document.activeElement?.getAttribute("data-testid")).toBe("talk-field");
    await sendIt();
    const sent = messages(store).find((one) => one.body === "This button does nothing");
    expect(sent?.room).toBe("owners");
    expect(sent?.intent).toBe("report");
  });

  it("offers nothing where the guess is the way pressed, or the words are only talk", async () => {
    await openTalk(open(), sam);
    await type("Bins go out tonight");
    expect(offered()).toBeNull();
    await press(document.querySelector('[data-testid="talk-way-owners"]'));
    await type("Please add a field for the plate");
    expect(offered()).toBeNull();
  });

  it("is the host's guess where the host lends one", async () => {
    const guesser: IntentGuesser = async (text) => (text === "Nice find" ? "request" : undefined);
    await openTalk(open(), sam, guesser);
    await type("Nice find");
    expect(offered()?.textContent).toBe("Sounds like a request. Send it to the owners instead?");
    expect(pressed()).toBe("people");
  });

  it("sends where the chip is, whatever the words sound like", async () => {
    const store = open();
    await openTalk(store, sam);
    await type("This button does nothing");
    await sendIt();
    expect(messages(store).find((one) => one.body === "This button does nothing")?.room).toBe("household");
  });

  it("no longer says what the words read as and where they go under the field", async () => {
    await openTalk(open(), sam);
    await type("Bins go out tonight");
    expect(document.querySelector('[data-testid="talk-guess"]')).toBeNull();
    expect(document.querySelector('[data-testid="talk-composer"]')?.textContent).not.toMatch(/Reads as|Goes to/);
  });
});

describe("a way this seat cannot use", { timeout: 30_000 }, () => {
  it("is not listed: no chip for it and no line under the field saying why", async () => {
    // No AI is lent this page.
    await openTalk(open(), sam);
    expect(document.querySelector('[data-testid="talk-way-ai"]')).toBeNull();
    expect(document.querySelector('[data-testid="talk-why"]')).toBeNull();
    expect(document.querySelector('[data-testid="talk-composer"]')?.textContent).not.toMatch(/Not here/);
    expect([...document.querySelectorAll('[data-testid^="talk-way-"]')].map((one) => one.getAttribute("data-testid"))).toEqual(["talk-way-owners", "talk-way-people"]);
  });

  it("leaves a visitor only the owners", async () => {
    await openTalk(open(), stranger);
    expect([...document.querySelectorAll('[data-testid^="talk-way-"]')].map((one) => one.getAttribute("data-testid"))).toEqual(["talk-way-owners"]);
    expect(document.querySelector('[data-testid="talk-composer"]')?.textContent).not.toMatch(/visitors may only/);
  });
});
