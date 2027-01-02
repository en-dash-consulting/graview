// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { MemoryRouter } from "react-router";
import type { PageContext } from "../../src/page-context.js";
import { createTalkDock } from "../../src/talk-door.js";
import { TalkPanel } from "../../src/talk-panel.js";

/*
 * TALK SAYS WHO READS WHAT IS SENT (Graview HQ feature:f-chat-rooms). Talk
 * posts to the app's room and to a record's thread by a way of its own: where
 * people who open the app's link read the room it goes to, it says so before
 * anything is sent, as a room's composer does — and nothing where it goes
 * only to members or to the owners.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const rooms = (read?: readonly string[]) =>
  defineApp({
    name: "household",
    schema: createSchema([task]),
    mutations: [],
    rooms: { household: { title: "Household", ...(read ? { read } : {}) }, owners: { title: "To the owners", to: "owners" } },
    policy: { grants: [{ roles: ["member"], mutations: "*" }] },
  });
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const READ = "People who open this app's link can read this, with your name.";

const open = (read?: readonly string[]) => {
  const app = rooms(read);
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }], edges: [] } as never });
};

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  localStorage.clear();
});
const settle = async () => {
  for (let tries = 0; tries < 30; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
};
async function openTalk(context: PageContext<AnySchema>): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // The dock as the face opens it from the bar.
  const dock = createTalkDock();
  dock.open();
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={["/tasks"]}>
        <TalkPanel context={context} dock={dock} />
      </MemoryRouter>,
    ),
  );
  await settle();
  return host;
}
const notice = (page: HTMLElement) => page.querySelector('[data-testid="talk-composer"] [data-testid="composer-readers"]')?.textContent ?? null;
const press = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => (el as HTMLElement).click());
  await settle();
};

describe("Talk says who reads what is sent", () => {
  it("says it where its words go to a room the link's seats read, wired to the field", async () => {
    const page = await openTalk({ store: open(), principal: sam, linkSeat: visitor });
    await press(page.querySelector('[data-testid="talk-way-people"]'));
    expect(page.querySelector('[data-testid="talk-ways"]')?.getAttribute("data-way")).toBe("people");
    expect(notice(page)).toBe(READ);
    const described = page.querySelector('[data-testid="talk-field"]')!.getAttribute("aria-describedby")!.split(" ");
    expect(described).toContain(page.querySelector('[data-testid="talk-composer"] [data-testid="composer-readers"]')!.id);
  });

  it("says nothing where the words go to the owners", async () => {
    const page = await openTalk({ store: open(), principal: sam, linkSeat: visitor });
    await press(page.querySelector('[data-testid="talk-way-owners"]'));
    expect(page.querySelector('[data-testid="talk-ways"]')?.getAttribute("data-way")).toBe("owners");
    expect(notice(page)).toBeNull();
  });

  it("says nothing where the room goes only to members, or the link lets nobody in", async () => {
    const closed = await openTalk({ store: open(["member"]), principal: sam, linkSeat: visitor });
    await press(closed.querySelector('[data-testid="talk-way-people"]'));
    expect(closed.querySelector('[data-testid="talk-ways"]')?.getAttribute("data-way")).toBe("people");
    expect(notice(closed)).toBeNull();
    await act(async () => root?.unmount());
    host?.remove();
    const shut = await openTalk({ store: open(), principal: sam, linkSeat: null });
    await press(shut.querySelector('[data-testid="talk-way-people"]'));
    expect(shut.querySelector('[data-testid="talk-ways"]')?.getAttribute("data-way")).toBe("people");
    expect(notice(shut)).toBeNull();
  });
});
