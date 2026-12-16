// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { aggregateId } from "@graview/layout";
import { withFocus, type ViewState } from "@graview/layout/view";
import { declaredViews, fetchDeclaredLenses } from "@graview/primitives";
import { useNavigation } from "@graview/react/provider";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createPageRegistry, PagesApp, type PageComponent } from "../../src/index.js";
import { theOneFaceHasCome } from "./on-the-one-face.js";

/**
 * A PRESS ON A LIST KEPT FROM THE SEAT SAYS WHY (Graview HQ
 * feature:f-kind-list-roles-last-doors). The tasks' list is the owners'
 * (its list item's `roles`, `views.items`). At the city, a press on the tasks' district
 * — the scene choosing it — opened the list for an owner and, for a viewer,
 * did nothing anyone could see. It now says, politely and at the foot of
 * the page, that the list is not open to them; an owner still goes in.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocument({ ...tasks, views: { ...tasks.views, items: [...(tasks.views?.items ?? []), { id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } }, { today: () => "2026-10-06" });
if (!compiled.ok) throw new Error(`tasks with a list said for the owners did not compile: ${JSON.stringify(compiled.findings)}`);
const app = compiled.app as GraviewApp<AnySchema>;

const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const seed = {
  nodes: [
    { id: "t1", kind: "task", label: "Write the brief", status: "todo", createdBy: "p2" },
    { id: "p1", kind: "person", label: "Ada" },
    { id: "p2", kind: "person", label: "Grace" },
  ],
  edges: [{ id: "e1", kind: "assigned-to", from: "t1", to: "p2" }],
};

/** The scene's own way of choosing, as a press on a district chooses it: held by a person's page drawn inside the face. */
let choose: ((focus: string) => void) | undefined;
const Person: PageComponent<AnySchema> = () => {
  const { view, go } = useNavigation();
  choose = (focus) => go(withFocus(view as ViewState, focus));
  return <main>A person</main>;
};

beforeAll(() => fetchDeclaredLenses());

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
  choose = undefined;
});

async function until(holds: () => boolean, what: string, within = 5000) {
  for (const end = Date.now() + within; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((done) => setTimeout(done, 10));
    });
    if (holds()) return;
    if (Date.now() > end) throw new Error(`waited ${within} ms for ${what}`);
  }
}

/** At the city, as a seat, the tasks' district pressed: what is said, and where the face then stands. */
async function pressTheTasks(principal: Principal) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });
  const registry = createPageRegistry<AnySchema, PageComponent<AnySchema>>(app.schema).register("person", "record", Person);
  await act(async () => root.render(<PagesApp context={{ store, views: declaredViews(app), principal }} registry={registry} initialPath="/people/p2" />));
  await theOneFaceHasCome(host);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  const sheet = () => host.querySelector<HTMLElement>("[data-graview-one-place]")!;
  await act(async () => void sheet().dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true })));
  await until(() => sheet().hasAttribute("data-graview-away") && choose !== undefined, "the city");
  await act(async () => choose!(aggregateId("task")));
  await act(async () => new Promise((done) => setTimeout(done, 50)));
  return { said: host.querySelector("[data-graview-list-kept]")?.textContent ?? "", standing: sheet().getAttribute("data-graview-standing-on") };
}

describe("a press on the tasks' district at the city", () => {
  it("says to a seat outside the list's roles that the list is not open to it, and opens nothing", async () => {
    const { said, standing } = await pressTheTasks(VIEWER);
    expect(said).toBe("The list of tasks is not open to you.");
    expect(standing).not.toBe("kind:task");
  });

  it("opens the list for a seat in its roles, and says nothing of it", async () => {
    const { said, standing } = await pressTheTasks(OWNER);
    expect(said).toBe("");
    expect(standing).toBe("kind:task");
  });
});
