// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * WITH CHAT OFF, NOTHING OF CHAT IS DRAWN OR ROUTED (Graview HQ
 * feature:f-host-turns-chat-off). A host turns chat off by opening the
 * store with `chat: false`; the face then routes no room and no
 * Conversations, and draws no thread under a record — whatever the graph
 * already holds of what was said.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { household: { title: "Household" }, "task-talk": { title: "Comments", about: "task" } },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora" };

/** A store where Nora said something in the room and on the van, with chat as the host says. */
function open(chat: boolean) {
  let clock = 0;
  const said = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    now: () => `2026-11-26T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }, { id: "p-sam", kind: "person", label: "Sam" }, { id: "p-nora", kind: "person", label: "Nora" }] as never, edges: [] },
  });
  said.apply({ name: "post-message", args: { room: "household", body: "Bins go out tonight." } }, { author: nora });
  said.apply({ name: "post-message", args: { room: "task-talk", about: "t-van", body: "Saturday works." } }, { author: nora });
  // Opened again from what it holds, as a host opens it, with chat on or off.
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    ...(chat ? {} : { chat: false }),
    snapshot: said.graph.snapshot(),
  });
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
async function draw(store: Store<AnySchema>, path: string): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: sam }} initialPath={path} />));
  // Long enough for a lazily drawn room, thread or list to arrive.
  for (let tries = 0; tries < 40; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  return host;
}

describe("with chat on", () => {
  it("routes the room, Conversations and the record's thread", async () => {
    expect((await draw(open(true), "/~rooms/household")).textContent).toContain("Bins go out tonight.");
    await act(async () => root?.unmount());
    expect((await draw(open(true), "/~conversations")).textContent).toContain("Saturday works.");
    await act(async () => root?.unmount());
    expect((await draw(open(true), "/tasks/t-van")).textContent).toContain("Saturday works.");
  });
});

describe("with chat off", () => {
  it("routes no room, no Conversations, and draws no thread under a record", async () => {
    expect((await draw(open(false), "/~rooms/household")).textContent).not.toContain("Bins go out tonight.");
    await act(async () => root?.unmount());
    expect((await draw(open(false), "/~conversations")).textContent).not.toContain("Saturday works.");
    await act(async () => root?.unmount());
    const record = await draw(open(false), "/tasks/t-van");
    expect(record.textContent).toContain("Book the van");
    expect(record.textContent).not.toContain("Saturday works.");
  });
});
