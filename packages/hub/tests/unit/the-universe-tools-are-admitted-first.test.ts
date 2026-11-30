import { describe, expect, it } from "vitest";
import { universeTools } from "../../src/runtime/tools.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * THE UNIVERSE'S THREE TOOLS, one surface on every host: each admitted before
 * it reads anything, each answering in a sentence first, none acting.
 */

const notes = {
  format: "graview-document",
  formatVersion: 1,
  name: "Notes",
  kinds: { note: { noun: "note", plural: "notes", label: "{title}", fields: { title: { type: "string", required: true } } } },
  acts: { "add-note": { title: "Add a note", creates: "note" } },
};

describe("the universe tools", () => {
  it("are describe_universe, find_everywhere and route, all read-only, and each answers with its sentence", async () => {
    const universe = host([held("@nick/notes", notes, { nodes: [{ id: "note:a", kind: "note", title: "Florist call" }], edges: [] })]);
    const tools = universeTools(universe, () => seatOf(), { untrusted: "Host's own note." });
    expect(tools.map((tool) => [tool.name, tool.readOnly])).toEqual([
      ["describe_universe", true],
      ["find_everywhere", true],
      ["route", true],
    ]);
    const found = await tools[1]!.run({ query: "florist" }, null);
    expect(found.text).toMatch(/^1 match in 1 app/);
    expect(found.structured["untrusted"]).toBe("Host's own note.");
    expect((await tools[0]!.run({}, null)).text).toMatch(/^1 app in 1 space/);
    expect((await tools[2]!.run({ said: "the florist call note" }, null)).text).toMatch(/^Most likely/);
    expect(universe.recorded.admitted).toEqual(["find", "describe", "route"]);
  });

  it("refuses every call the host does not admit, with its sentence and when to try again", async () => {
    const universe = host([held("@nick/notes", notes, { nodes: [], edges: [] })], { admit: () => ({ refused: "Too many calls this minute.", retryAfterMs: 1000 }) });
    for (const tool of universeTools(universe, () => seatOf())) {
      const got = await tool.run({ query: "x", said: "x" }, null);
      expect(got).toMatchObject({ isError: true, text: "Too many calls this minute.", retryAfterMs: 1000 });
    }
    expect(universe.recorded.asked).toEqual([]);
  });
});
