// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { stubFast } from "@graview/tools/inline-ai";
import { describe, expect, it, vi } from "vitest";
import { betterButton, menu, openMenuOnTheList, outline, rendered, wait } from "./better-ui-fixture.js";

/*
 * A HOST THAT TURNS BETTER UI OFF (`ai.betterUi: "off"`, Graview HQ
 * feature:f-menu-quiet-outline-and-copy-prompt): the menu has no Better UI
 * button, and nothing of Better UI's outline is fetched or drawn. Alone in
 * its file, so nothing before it fetched the outline.
 */
const fetched = vi.hoisted(() => ({ outline: 0, agent: 0 }));
vi.mock("../../../primitives/src/section-outline.js", async (actual) => {
  fetched.outline += 1;
  return await actual();
});
vi.mock("../../../primitives/src/section-better.js", async (actual) => {
  fetched.agent += 1;
  return await actual();
});

describe("betterUi off", () => {
  it("off: no Better UI button, and its outline is never fetched or drawn", { timeout: 30_000 }, async () => {
    const before = fetched.outline;
    const host = await rendered({ fast: stubFast(), betterUi: "off" });
    // Opened again as Better UI's part would arrive, so its absence is not only that it had not yet arrived.
    await openMenuOnTheList(host);
    await wait(300);
    expect(menu()).not.toBeNull();
    expect(betterButton()).toBeNull();
    // The menu's own box and Chat stay.
    expect(menu()!.querySelector('[data-menu-mode="chat"]')).not.toBeNull();
    expect(outline()).toBeNull();
    expect(fetched.outline).toBe(before);
  });

});
