// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { holdHostRecords, Store, type AnySchema, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PagesApp, type PageContext } from "../../src/index.js";

/*
 * A LIST OF RECORDS THE HOST KEEPS SAYS WHAT IT COULD NOT READ (Graview HQ
 * feature:f-host-backed-kinds). The records the page was served are drawn
 * as any kind's are; where the host could not be reached for them, the
 * connection dropped, or there are more than the page holds, one quiet
 * line says so, and the rest of the page is drawn as ever.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: { app: { host: "apps", label: "{name}", plural: "Apps", fields: { name: { type: "string", required: true } } } },
  acts: { "leave-app": { title: "Leave", on: "app", host: "app.leave" } },
};
const ada: Principal = { kind: "human", id: "ada" };

async function opened() {
  const system = systemDeclaration({ manifest: { collections: { apps: { fields: { name: "string" }, acts: ["app.leave"] } } }, hashes: [declarationHash(yours)], app: "app_yours" });
  const compiled = compileDocument(yours, { system, app: "app_yours" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const store = new Store<AnySchema>({ schema: compiled.app.schema, mutations: (compiled.app.mutations ?? []) as never });
  const held = holdHostRecords(store.graph, ["app"]);
  held.fold({ kind: "app", whole: true, records: [{ id: "a1", fields: { name: "Ledger" }, version: "1" }] });
  const context: PageContext<AnySchema> = { store, views: createViews(store.schema), principal: ada };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={context} initialPath="/apps" />));
  return {
    store,
    held,
    host,
    done: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

describe("a list of records the host keeps", () => {
  it("draws what the page was served, and says in one line what it could not read", async () => {
    const { store, held, host, done } = await opened();
    expect(host.textContent).toContain("Ledger");
    expect(host.querySelector('[data-testid="host-window"]')).toBeNull();
    await act(async () => {
      held.fold({ kind: "app", records: [], unreached: "Couldn't reach Graview Cloud for your apps." });
      store.reread();
    });
    expect(host.querySelector('[data-testid="host-window"]')?.textContent).toBe("Couldn't reach Graview Cloud for your apps.");
    // What was read before stays drawn.
    expect(host.textContent).toContain("Ledger");
    await act(async () => {
      held.fold({ kind: "app", whole: true, cut: true, records: [{ id: "a1", fields: { name: "Ledger" }, version: "1" }] });
      store.reread();
    });
    // As many as the window holds, however wide the host's tier makes it (Graview HQ feature:f-limits-as-data).
    expect(host.querySelector('[data-testid="host-window"]')?.textContent).toBe("Showing the first 1.");
    await done();
  });
});
