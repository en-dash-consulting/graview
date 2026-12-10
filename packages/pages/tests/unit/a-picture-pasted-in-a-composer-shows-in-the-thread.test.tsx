// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type FileValue, type HostFiles, type MessageRecord, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * A PICTURE PASTED IN A COMPOSER SHOWS IN THE THREAD (Graview HQ
 * feature:f-chat-pictures). Pasted, dropped or picked, a picture goes to
 * the host's upload as a record's picture does, waits small above the field
 * with a way to take it off, and is posted with the words, or alone; the
 * thread shows it small, and it opens full size. A host that takes no
 * pictures, and a seat that may not attach them, are offered no way to.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };
const stranger: Principal = { kind: "visitor", id: "visitor:1", name: "a visitor", roles: [] };

function open() {
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, snapshot: { nodes: [], edges: [] } });
}

const sent: string[] = [];
const files: HostFiles = {
  maxBytes: 5_000_000,
  kinds: ["image/*"],
  async upload(file: Blob, name: string): Promise<FileValue> {
    sent.push(name);
    return { href: `/graview/files/${sent.length}.png`, name, type: file.type || "image/png", bytes: file.size };
  },
};

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  sent.length = 0;
});
const settle = async (page: HTMLElement, ready: string) => {
  for (let tries = 0; tries < 150 && !page.querySelector(ready); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  expect(page.querySelector(ready)).not.toBeNull();
};
async function draw(store: Store<AnySchema>, who: Principal, withFiles: HostFiles | undefined): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: who, ...(withFiles ? { files: withFiles } : {}) }} initialPath="/~rooms/household" />));
  await settle(host, '[data-testid="composer-field"]');
  return host;
}
function paste(target: HTMLElement, pictures: readonly File[], words = "") {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { files: pictures, types: ["Files"], getData: () => words } });
  target.dispatchEvent(event);
  return event;
}

describe("a picture in a composer", () => {
  it("pasted, is sent to the host, waits above the field, and is posted alone", async () => {
    const store = open();
    const page = await draw(store, sam, files);
    await settle(page, '[data-testid="composer-attach"]');
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    let event!: Event;
    await act(async () => {
      event = paste(field, [new File(["png"], "shot.png", { type: "image/png" })]);
    });
    expect(event.defaultPrevented).toBe(true);
    await settle(page, '[data-testid="composer-picture"]');
    expect(sent).toEqual(["shot.png"]);
    const send = page.querySelector<HTMLButtonElement>('[data-testid="composer-send"]')!;
    expect(send.disabled).toBe(false);
    await act(async () => send.click());
    const [message] = store.graph.nodesOfKind("message") as unknown as MessageRecord[];
    expect(message!.body).toBe("");
    expect(message!.pictures?.map((one) => one.href)).toEqual(["/graview/files/1.png"]);
    // Sent: the composer carries nothing, and the thread shows it small.
    expect(page.querySelector('[data-testid="composer-picture"]')).toBeNull();
    await settle(page, '[data-testid="message-pictures"] [data-graview-gallery]');
  });

  it("taken off before it is sent, is not posted", async () => {
    const store = open();
    const page = await draw(store, sam, files);
    await settle(page, '[data-testid="composer-attach"]');
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    await act(async () => void paste(field, [new File(["png"], "shot.png", { type: "image/png" })]));
    await settle(page, '[data-testid="composer-picture-remove"]');
    await act(async () => page.querySelector<HTMLButtonElement>('[data-testid="composer-picture-remove"]')!.click());
    expect(page.querySelector('[data-testid="composer-picture"]')).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(page.querySelector<HTMLButtonElement>('[data-testid="composer-send"]')!.disabled).toBe(true);
  });

  it("is offered nowhere the host takes no pictures, and a paste there is left to the field", async () => {
    const page = await draw(open(), sam, undefined);
    expect(page.querySelector('[data-testid="composer-attach"]')).toBeNull();
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    let event!: Event;
    await act(async () => {
      event = paste(field, [new File(["png"], "shot.png", { type: "image/png" })]);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(sent).toEqual([]);
  });

  it("copied with words, pastes as the words", async () => {
    const page = await draw(open(), sam, files);
    await settle(page, '[data-testid="composer-attach"]');
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    let event!: Event;
    await act(async () => {
      event = paste(field, [new File(["png"], "cells.png", { type: "image/png" })], "Rent, 1200");
    });
    expect(event.defaultPrevented).toBe(false);
    expect(sent).toEqual([]);
  });

  it("is offered no visitor the owner did not allow", async () => {
    const page = await draw(open(), stranger, files);
    expect(page.querySelector('[data-testid="composer-attach"]')).toBeNull();
  });
});
