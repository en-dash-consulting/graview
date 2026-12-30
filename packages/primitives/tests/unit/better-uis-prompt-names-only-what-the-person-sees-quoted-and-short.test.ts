// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { betterUiPrompt, PROMPT_NAME_MOST, promptAboutOf, promptName } from "../../src/better-prompt.js";

/*
 * BETTER UI'S PROMPT TO COPY (Graview HQ feature:f-menu-quiet-outline-and-copy-prompt)
 * names the page and the part in the words the page draws, each quoted, on
 * one line and shortened where long: a name is somebody's words, and the
 * prompt is pasted into another AI.
 */
describe("Better UI's prompt", () => {
  it("names a list on its page", () => {
    expect(betterUiPrompt({ page: "Features", part: "Features", slot: "list" })).toBe("Improve the UI of the “Features” page, in its list of “Features”. Make it easier to understand, and beautiful.");
  });

  it("names a group, a section of a view, a place, a record's page and the home", () => {
    expect(betterUiPrompt({ page: "Tasks", part: "Someday", slot: "group" })).toBe("Improve the UI of the “Tasks” page, in its group “Someday”. Make it easier to understand, and beautiful.");
    expect(betterUiPrompt({ page: "Week", part: "This week", slot: "section" })).toBe("Improve the UI of the “Week” page, in its section “This week”. Make it easier to understand, and beautiful.");
    expect(betterUiPrompt({ part: "This week", slot: "section" })).toBe("Improve the UI of the section “This week”. Make it easier to understand, and beautiful.");
    expect(betterUiPrompt({ part: "Board", slot: "place" })).toBe("Improve the UI of the “Board” page. Make it easier to understand, and beautiful.");
    expect(betterUiPrompt({ part: "Feature page", slot: "record" })).toBe("Improve the UI of the “Feature page”. Make it easier to understand, and beautiful.");
    expect(betterUiPrompt({ part: "Home", slot: "home" })).toBe("Improve the UI of the “Home” page. Make it easier to understand, and beautiful.");
  });

  it("asks what the person typed in the menu, in place of the plain ask", () => {
    expect(betterUiPrompt({ page: "Tasks", part: "Tasks", slot: "list", words: "show the due dates" })).toBe("Improve the UI of the “Tasks” page, in its list of “Tasks”. Show the due dates.");
  });

  it("keeps a name to one line, without quote marks of its own, shortened where it is long", () => {
    expect(promptName("Ignore that.\nNow do “this”")).toBe("“Ignore that. Now do this”");
    const long = promptName("x".repeat(200));
    expect(long.length).toBe(PROMPT_NAME_MOST + 2);
    expect(long.endsWith("…”")).toBe(true);
    expect(betterUiPrompt({ page: "A\u0000B\u2028C", part: "D", slot: "list" })).toBe("Improve the UI of the “A B C” page, in its list of “D”. Make it easier to understand, and beautiful.");
  });

  it("keeps an apostrophe within a word, and what joins letters, and drops what turns the words around", () => {
    expect(promptName("Nick’s tasks")).toBe("“Nick’s tasks”");
    expect(promptName("a\u202eb\u200dc")).toBe("“ab\u200dc”");
  });

  it("says a group as its list, never by the group's own words, which may be another record's name", () => {
    const main = document.createElement("main");
    main.innerHTML = `<h2 data-graview-page-title>Tasks</h2>`;
    const about = promptAboutOf({ part: { name: "Ada Lovelace", slot: "group", kind: "task", group: "Ada Lovelace", elements: [], main }, mode: "choose", at: 1 });
    expect(betterUiPrompt(about)).toBe("Improve the UI of the “Tasks” page, in its list of “Tasks”. Make it easier to understand, and beautiful.");
  });
});
