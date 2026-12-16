// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z, type Principal } from "@graview/core";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { pageOfStop } from "../../src/embed.js";
import { mount, preload, type EmbedHandle, type EmbedOptions } from "../../src/index.js";

/**
 * A STOP NAMES NO LIST ITS ROLES KEEP FROM THE SEAT (Graview HQ
 * feature:f-kind-list-roles-last-doors). On the one face a stop handed with
 * no path names the page it opens at, and a kind's group or card
 * (`#focus=agg:task`) named its list. The tasks' list here is the owners'
 * (its list item's `roles`, `viewItems`): a stop opens it for an owner, and for a
 * member names no page, so the face opens where it would with no stop;
 * a task's own page is still named for both.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "Errands", schema: createSchema([task]), mutations: [], viewItems: [{ id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } as never);
const seed = { nodes: [{ id: "t1", kind: "task", label: "Buy stamps" }], edges: [] };
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const MEMBER: Principal = { kind: "human", id: "p2", roles: ["member"] };

beforeAll(() => preload());

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const done of mounted.splice(0)) await done();
  window.history.replaceState(null, "", "/");
});

async function until(ready: () => boolean) {
  for (let turn = 0; turn < 200 && !ready(); turn++) await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
}

/** Where the face stands once mounted at a stop as a seat. */
async function openedAt(principal: Principal, stop: string): Promise<string | undefined> {
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: EmbedHandle | undefined;
  await act(async () => {
    handle = mount(host, { app, seed, fonts: false, studio: false, principal, stop } as EmbedOptions);
  });
  await act(async () => handle!.drawn());
  mounted.push(async () => {
    await act(async () => handle!.unmount());
    host.remove();
  });
  await until(() => handle!.where().path !== undefined);
  return handle!.where().path;
}

describe("pageOfStop", () => {
  it("names a kind's list only where the seat is drawn it", () => {
    const kindOf = (id: string) => (id.startsWith("t") ? "task" : undefined);
    expect(pageOfStop("#focus=agg:task", app.schema, kindOf, [], () => true)).toBe("/tasks");
    expect(pageOfStop("#focus=agg:task", app.schema, kindOf, [], () => false)).toBeUndefined();
    expect(pageOfStop("#focus=t1", app.schema, kindOf, [], () => false)).toBe("/tasks/t1");
  });
});

describe("the embed, mounted at a stop that names a kind's group", () => {
  it("opens the list for a seat in its roles", async () => {
    expect(await openedAt(OWNER, "#focus=agg:task")).toBe("/tasks");
  });

  it("opens no list for a seat outside them", async () => {
    expect(await openedAt(MEMBER, "#focus=agg:task")).not.toMatch(/^\/tasks(\?|$)/);
  });
});
