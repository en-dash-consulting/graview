// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { stubFast } from "@graview/tools/inline-ai";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { betterButton, openMenuOnTheList, outline, pointer, rendered, until, wait } from "./better-ui-fixture.js";

/*
 * BETTER UI OUTLINES ITS PART ONLY WHILE HOVERED (Graview HQ
 * feature:f-menu-quiet-outline-and-copy-prompt): the dashed outline over
 * the part a menu is open on shows only while the pointer is on Better UI's
 * button or the keyboard is in it, never just because the menu is open.
 */
describe("Better UI's outline", () => {
  it("is not drawn as the menu opens, and is drawn only while the pointer is on Better UI or the keyboard is in it", { timeout: 30_000 }, async () => {
    const host = await rendered({ fast: stubFast() });
    await openMenuOnTheList(host);
    expect(betterButton()).not.toBeNull();
    await wait(100);
    expect(outline()).toBeNull();

    await act(async () => void betterButton()!.dispatchEvent(pointer("pointerover")));
    await until(() => outline() !== null);
    expect(outline()).not.toBeNull();
    await act(async () => void betterButton()!.dispatchEvent(pointer("pointerout")));
    await wait(30);
    expect(outline()).toBeNull();

    await act(async () => betterButton()!.focus());
    await until(() => outline() !== null);
    expect(outline()).not.toBeNull();
    await act(async () => betterButton()!.blur());
    await wait(30);
    expect(outline()).toBeNull();
  });
});

describe("a host that says nothing of betterUi", () => {
  it("unsaid: Better UI is today's, and needs a model", { timeout: 30_000 }, async () => {
    const host = await rendered({});
    // Opened again as Better UI's part would arrive, so its absence is not only that it had not yet arrived.
    await openMenuOnTheList(host);
    await wait(300);
    expect(betterButton()).toBeNull();
  });
});
