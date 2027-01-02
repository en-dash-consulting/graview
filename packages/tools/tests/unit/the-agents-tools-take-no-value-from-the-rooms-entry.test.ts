import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/*
 * THE AGENT'S TOOLS TAKE NO VALUE FROM THE ROOMS ENTRY. The module that
 * answers an agent's acts is reached from the menu's lazy part; a value it
 * imports from `@graview/core/rooms` joins that entry to the part, and a
 * menu that missed the network once could then never be fetched again in
 * Firefox, whose failed import of a shared chunk stands for the document's
 * life (`pnpm verify offline`, tryAgainBringsItInPlaceAndKeepsTheKeyboard).
 * What it needs of rooms for every page is on the main entry (`readByLink`).
 */
describe("the agent's tools module", () => {
  it("imports only types from @graview/core/rooms", () => {
    const source = readFileSync(fileURLToPath(new URL("../../src/agent/tools.ts", import.meta.url)), "utf8");
    const fromRooms = [...source.matchAll(/^import\s+(type\s+)?\{([^}]*)\}\s+from\s+"@graview\/core\/rooms";/gm)];
    const values = fromRooms.flatMap(([, allTypes, names]) => (allTypes ? [] : names!.split(",").map((one) => one.trim()).filter((one) => one !== "" && !one.startsWith("type "))));
    expect(values).toEqual([]);
  });
});
