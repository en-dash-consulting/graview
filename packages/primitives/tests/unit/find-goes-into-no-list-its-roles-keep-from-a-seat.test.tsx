// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { EMPTY_VIEW } from "@graview/layout";
import { GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { declaredViews, FindBox } from "../../src/index.js";

/**
 * FIND GOES INTO NO LIST ITS ROLES KEEP FROM A SEAT (Graview HQ
 * feature:f-kind-list-roles-last-doors). The tasks' own list is the
 * owners' (its list item's `roles`, `views.items`). Find offered a viewer the row that
 * "Goes into the tasks, all of them" and, under several kinds' records, the
 * row to all the tasks the words match — both into a list the viewer is
 * never drawn. A viewer is offered neither, and still finds every task its
 * sight shows; an owner is offered both, and the people's list, said for
 * nobody, stays offered to the viewer.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
// Every task in the viewer's sight: the list is kept from it, never its records.
const sees = [{ roles: ["owner", "viewer"], kinds: ["task", "person"] }];
const compiled = compileDocument({ ...tasks, policy: { ...tasks.policy, sees }, views: { ...tasks.views, items: [...(tasks.views?.items ?? []), { id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } }, { today: () => "2026-10-06" });
if (!compiled.ok) throw new Error(`tasks with a list said for the owners did not compile: ${JSON.stringify(compiled.findings)}`);
const app = compiled.app as GraviewApp<AnySchema>;

const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const seed = {
  nodes: [
    ...Array.from({ length: 7 }, (_, at) => ({ id: `t${at}`, kind: "task", label: `Garden bed ${at + 1}`, status: "todo", createdBy: "p2" })),
    { id: "p1", kind: "person", label: "Ada Garden" },
    { id: "p2", kind: "person", label: "Grace Garden" },
  ],
  edges: [],
};

/** What Find last said aloud of what it found. */
let said = "";

/** The rows Find offers a seat for these words, by what each is about. */
async function rowsFor(principal: Principal, q: string): Promise<readonly { readonly about: string | null; readonly text: string }[]> {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(() => {
    root.render(
      <GraviewProvider store={store} views={declaredViews(app)} principal={principal} initialView={{ ...EMPTY_VIEW, q }}>
        <FindBox />
      </GraviewProvider>,
    );
  });
  const rows = [...host.querySelectorAll("[data-about]")].map((row) => ({ about: row.getAttribute("data-about"), text: row.textContent ?? "" }));
  said = host.querySelector('[data-testid="find-count"]')?.textContent ?? "";
  await act(() => root.unmount());
  host.remove();
  return rows;
}
const about = (rows: readonly { readonly about: string | null; readonly text: string }[], what: string) => rows.filter((row) => row.about === what);

describe("Find, for words that name a kind whose list is said for a role", () => {
  it("offers a seat in the role the row into the list", async () => {
    expect(about(await rowsFor(OWNER, "tasks"), "kind").map((row) => row.text).join(" ")).toMatch(/tasks/i);
  });

  it("offers a seat outside it no row into the list, and counts none aloud", async () => {
    const rows = await rowsFor(VIEWER, "tasks");
    expect(about(rows, "kind").filter((row) => /tasks/i.test(row.text))).toEqual([]);
    expect(said).not.toMatch(/place or rule|places and rules/);
  });

  it("still offers that seat the row into a list said for nobody", async () => {
    expect(about(await rowsFor(VIEWER, "people"), "kind").map((row) => row.text).join(" ")).toMatch(/people/i);
  });
});

describe("Find, for words that match several kinds' records", () => {
  it("offers a seat in the role the row to all the tasks they match", async () => {
    expect(about(await rowsFor(OWNER, "garden"), "all")).toHaveLength(1);
  });

  it("offers a seat outside it no row to all of them, and the tasks it finds", async () => {
    const rows = await rowsFor(VIEWER, "garden");
    expect(about(rows, "all")).toEqual([]);
    expect(about(rows, "node").filter((row) => /Garden bed/.test(row.text)).length).toBeGreaterThan(0);
  });
});
