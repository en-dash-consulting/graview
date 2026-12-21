// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider, useGraview, type AiDesk } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { FindBox, registerDefaultViews } from "../../src/index.js";
import { heldOf, tell } from "../../src/quick-ask-desk.js";

/**
 * FIND'S BOX NAMES ONLY THE KEYS IT HOLDS (Graview HQ
 * feature:f-bar-search-corner-cases). Where the quick ask holds Command-K,
 * the scene's box said it answered to it still; it names `/` alone there,
 * as the bar's magnifier and the pages' box do.
 */
const schema = createSchema([defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" })]);

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

describe("the scene's Find box", () => {
  it("names / alone where the quick ask holds Command-K, and Command-K too where it does not", async () => {
    let desk: AiDesk | undefined;
    const Reads = () => ((desk = useGraview().aiDesk), null);
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () =>
      root.render(
        <GraviewProvider store={new Store({ schema, mutations: [], invariants: [] })} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
          <Reads />
          <FindBox />
        </GraviewProvider>,
      ),
    );
    cleanup = async () => {
      await act(async () => root.unmount());
      host.remove();
    };
    const keys = () => host.querySelector('[data-testid="find-box"]')!.getAttribute("aria-keyshortcuts");
    expect(keys()).toBe("/ Meta+K Control+K");
    await act(async () => {
      heldOf(desk!).drawn = 1;
      tell(heldOf(desk!));
    });
    expect(keys()).toBe("/");
  });
});
