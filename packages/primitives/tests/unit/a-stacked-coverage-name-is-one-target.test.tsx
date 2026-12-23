// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, z } from "@graview/core";
import { EMPTY_VIEW, aggregateId } from "@graview/layout";
import { GraviewProvider, Scene, createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, describe, expect, it } from "vitest";
import { createCoverageLens, registerDefaultViews } from "../../src/index.js";

/*
 * A STACKED COVERAGE NAME IS ONE TARGET. On a phone the coverage says in
 * words what covers each row, the names separated by commas. A name left
 * to wrap ("King" at the end of one line, "Iso" at the start of the next)
 * is a box as wide as both lines, laid over the names beside it, and a
 * press on one lands on another (the watch's control-covered, on the
 * discography's artists at 390 in WebKit). A name breaks only at a comma.
 */
class FakeResizeObserver {
  constructor(readonly callback: () => void) {}
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
const realRect = Element.prototype.getBoundingClientRect;
Element.prototype.getBoundingClientRect = function () {
  return { x: 0, y: 0, left: 0, top: 0, right: 390, bottom: 600, width: 390, height: 600, toJSON: () => ({}) } as DOMRect;
};
afterAll(() => {
  Element.prototype.getBoundingClientRect = realRect;
});

const risk = defineNode("risk", { fields: z.object({ label: z.string() }), plural: "Risks" });
const control = defineNode("control", { fields: z.object({ label: z.string() }), edges: { mitigates: { to: ["risk"] } }, plural: "Controls" });
const schema = createSchema([risk, control]);
const nodes = [
  { id: "r1", kind: "risk", label: "Data loss" },
  { id: "c1", kind: "control", label: "Nightly backups taken offsite" },
  { id: "c2", kind: "control", label: "King Iso" },
  { id: "c3", kind: "control", label: "Godemis" },
] as never[];
const edges = ["c1", "c2", "c3"].map((from) => ({ kind: "mitigates", from, to: "r1" }));

describe("a coverage stacked on a phone", () => {
  it("draws each covering name as one box that never wraps", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() =>
      root.render(
        <GraviewProvider
          store={new Store({ schema, mutations: [], invariants: [], snapshot: { nodes, edges } })}
          views={registerDefaultViews(schema, createViews(schema)).register(
            "risk",
            { cardinality: "many", fidelity: "full" },
            createCoverageLens({ rows: "risk", columns: "control", link: "mitigates" }).View as never,
            { title: "Covered" },
          )}
          initialView={{ ...EMPTY_VIEW, focusId: aggregateId("risk"), zoom: true }}
        >
          <Scene renderer="dom" />
        </GraviewProvider>,
      ),
    );
    expect(host.querySelector('[data-coverage-shape="stacked"]'), "the coverage is stacked at 390").not.toBeNull();
    const words = [...host.querySelectorAll<HTMLElement>(".graview-coverage-word")];
    expect(words.map((word) => word.textContent)).toEqual(["Nightly backups taken offsite", "King Iso", "Godemis"]);
    for (const word of words) {
      expect(word.style.display, word.textContent ?? "").toBe("inline-block");
      expect(word.style.whiteSpace, word.textContent ?? "").toBe("nowrap");
      expect(word.style.maxWidth, word.textContent ?? "").toBe("100%");
    }
    act(() => root.unmount());
    host.remove();
  });
});
