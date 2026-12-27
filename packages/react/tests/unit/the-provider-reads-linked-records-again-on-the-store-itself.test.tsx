// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { linkedRecordsOver } from "@graview/core/linked";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createViews, GraviewProvider, useGraph, useGraview } from "../../src/index.js";

/**
 * THE PROVIDER READS LINKED RECORDS AGAIN ON THE STORE ITSELF (FR-171).
 * A page draws the app as its seat is served it, and that view does only
 * what the seat may: as another app's records arrive, what the provider
 * tells to read again is the store the view is of, so a value worked out
 * through the link reads the far value on a page that keeps something from
 * its seat as on one that keeps nothing.
 */
function compiled(doc: unknown) {
  const result = compileDocument(doc);
  if (!result.ok) throw new Error(`compiles: ${JSON.stringify(result.findings)}`);
  return result.app;
}
const houseApp = compiled({
  format: "graview-document",
  formatVersion: 1,
  name: "House",
  kinds: { house: { fields: { street: { type: "string", required: true }, listPrice: { type: "number" } }, label: "{street}" } },
  acts: { "add-house": { creates: "house" } },
});
const houses = new Store<AnySchema>({ schema: houseApp.schema as AnySchema, snapshot: { nodes: [{ id: "h1", kind: "house", street: "12 Elm Street", listPrice: 450000 }], edges: [] } as never });
const scenarioApp = compiled({
  format: "graview-document",
  formatVersion: 1,
  name: "Purchase scenarios",
  kinds: {
    scenario: {
      fields: { name: { type: "string", required: true } },
      edges: { forHouse: { to: ["@nick/house/house"], cardinality: "one" } },
      computed: { price: { expr: "forHouse.listPrice", label: "Asking price" } },
    },
  },
  acts: { "add-scenario": { title: "Add a scenario", creates: "scenario" } },
});
const OWNER: Principal = { kind: "human", id: "acct_owner", roles: ["owner"] };
const host = linkedRecordsOver({ "@nick/house": { store: houses, name: "House", opens: () => true, href: (ref) => `/a/nick/house/${ref.id}` } });

/** The far house's price, as the page reads it through the link: drawn again as it arrives. */
function Prices() {
  useGraph();
  const read = useGraview().linkedReads?.read({ address: "@nick/house", kind: "house", id: "h1" });
  const record = read && "record" in read ? (read.record as { readonly fields?: { readonly listPrice?: unknown }; readonly listPrice?: unknown }) : undefined;
  return <pre data-testid="prices">{String(record?.fields?.listPrice ?? record?.listPrice)}</pre>;
}

let element: HTMLDivElement;
let root: Root;
beforeEach(() => {
  element = document.createElement("div");
  document.body.append(element);
  root = createRoot(element);
});
afterEach(() => {
  act(() => root.unmount());
  element.remove();
});

describe("a page whose app links another app's records", () => {
  it.each([
    ["keeps nothing from its seat", undefined],
    ["keeps something from its seat", { sees: [{ roles: "*" as const, kinds: ["scenario"] }] }],
  ])("that %s reads the far value once it arrives", async (_named, sight) => {
    const store = new Store<AnySchema>({
      schema: scenarioApp.schema as AnySchema,
      ...(sight ? { policy: { grants: [{ roles: "*" as const, mutations: "*" as const }], ...sight } as never } : {}),
      snapshot: { nodes: [{ id: "outright", kind: "scenario", name: "Buy it outright", forHouse: "house:h1" }], edges: [] } as never,
    });
    const before = store.version;
    await act(async () => root.render(<GraviewProvider store={store as never} views={createViews(scenarioApp.schema as never)} principal={OWNER} linkedRecords={host}><Prices /></GraviewProvider>));
    for (let tries = 0; tries < 50 && element.querySelector("[data-testid=prices]")?.textContent !== "450000"; tries++) await act(async () => new Promise((ready) => setTimeout(ready, 10)));
    expect(element.querySelector("[data-testid=prices]")?.textContent).toBe("450000");
    // Told on the store itself.
    expect(store.version).toBeGreaterThan(before);
  });
});
