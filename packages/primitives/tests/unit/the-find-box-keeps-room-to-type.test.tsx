// @vitest-environment jsdom
import { createSchema, defineNode, Store, z } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { registerDefaultViews, Shell } from "../../src/index.js";

/**
 * THE FIND BOX KEEPS ROOM TO TYPE IN. With a talk of a hundred characters
 * focused, the trail's crumb took the bar and left the Find box 23px wide —
 * under one character of room — and Chromium commits text that arrives
 * without a key (an input method, dictation, Playwright's insertText) into
 * a field that narrow with the caret left at the start: "Плинов" was
 * written "вонилП" and found nothing. Find is put away now until it is
 * asked for, and opened it takes the row (Graview HQ
 * feature:f-one-menu-as-drawn). jsdom lays nothing out, so this holds
 * the rules that give it the room; `the Find box asked in another script`
 * in scripts/verify-gauntlet.mjs holds the typing in a real browser.
 */
const LONG =
  "Über die Zuverlässigkeit verteilter Systeme: Erfahrungen aus a municipal water utility that grew faster than its database";
const talk = defineNode("talk", { fields: z.object({ label: z.string() }), plural: "Talks" });
const schema = createSchema([talk]);

const bar = () => {
  const store = new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "t1", kind: "talk", label: LONG }] as never, edges: [] } });
  const html = renderToStaticMarkup(
    <GraviewProvider store={store} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, focusId: "t1", selection: ["t1"] }}>
      <Shell<typeof schema> scheme="light" onScheme={() => {}} />
    </GraviewProvider>,
  );
  return new DOMParser().parseFromString(html, "text/html");
};

describe("the Find box keeps room to type in", () => {
  it("takes the whole row when it is opened, so no name on the bar squeezes it to a sliver", () => {
    // The Shell wears the one app bar; Find's place on it is put away until asked for, and then the app and its places step aside.
    const doc = bar();
    expect(doc.querySelector('[data-testid="app-find"]'), "the bar's place for Find").not.toBeNull();
    const rules = [...doc.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");
    expect(rules, "the app's name and its places step aside while Find is open").toContain(".graview-bar[data-finding] :is(.graview-bar-app,.graview-bar-mid,.graview-bar-views,.graview-nav-side){display:none}");
    expect(rules, "Find grows into the row it is given").toMatch(/\.graview-bar-find\{[^}]*flex:1 1 auto/);
  });

  it("the focused record is not named again over the picture, where its crumb stood on its own title", () => {
    expect(bar().querySelector('[data-testid="focused"]')).toBeNull();
  });
});
