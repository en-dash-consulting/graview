import { describe, expect, it } from "vitest";
import { describeUniverse } from "../../src/runtime/describe.js";
import { shapeOf } from "../../src/runtime/shape.js";
import type { UniverseDescription } from "../../src/runtime/types.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * DESCRIBE THE UNIVERSE (Graview HQ feature:f-universe-catalog-and-find): every
 * app's shape at once, as the seat may read it, and what the seat sees of
 * each now asked a bounded number of apps at a time, the rest named.
 */

const people = (name: string, fields: Record<string, unknown>) => ({
  format: "graview-document",
  formatVersion: 2,
  name,
  kinds: { person: { noun: "person", plural: "people", label: "{name}", fields: { name: { type: "string", required: true }, ...fields } } },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
});
const seed = (...names: string[]) => ({ nodes: names.map((name, i) => ({ id: `person:${i}`, kind: "person", name })), edges: [] });
const many = ["Ada Lovelace", "Bo Diddley", "Cy Twombly", "Di Fossey", "Ed Ruscha", "Flo Jo", "Gus Grissom", "Hal Holbrook"];

const answered = async (value: Promise<unknown>) => {
  const got = (await value) as UniverseDescription;
  expect("refused" in got, JSON.stringify(got)).toBe(false);
  return got;
};

describe("describe the universe", () => {
  it("says every app's shape at once, asks facts of a few, names the rest, and the cursor asks them next", async () => {
    const universe = host(
      [
        held("@neumo/crm", people("CRM", { email: { type: "email" }, phone: { type: "phone" } }), seed(...many), { recent: "2026-11-30" }),
        held("@nick/club", people("Club", { email: { type: "email" }, phone: { type: "phone" } }), seed(...many), { recent: "2026-11-29" }),
        held("@nick/party", people("Party", {}), seed("Zed"), { recent: "2026-11-01" }),
      ],
      { limits: { appsPerCall: 2 } },
    );
    const first = await answered(describeUniverse(universe, seatOf()));
    expect(first.apps.map((one) => [one.app.address, one.shape?.kinds.some((k) => k.kind === "person")])).toEqual([
      ["@neumo/crm", true],
      ["@nick/club", true],
      ["@nick/party", true],
    ]);
    expect(first.apps.filter((one) => one.facts).map((one) => one.app.address)).toEqual(["@neumo/crm", "@nick/club"]);
    expect(first.noFactsYet).toEqual(["@nick/party"]);
    expect(first.said).toMatch(/3 apps in 2 spaces; what this seat sees now, for 2 of them; 1 not yet asked/);
    expect(first.apps[0]!.facts).toMatchObject({ seen: expect.arrayContaining(["person"]), counts: { person: 8 }, store: "live" });
    expect(JSON.stringify(first)).not.toContain("sketch");

    const second = await answered(describeUniverse(universe, seatOf(), { after: first.next! }));
    expect(second.apps.filter((one) => one.facts).map((one) => one.app.address)).toEqual(["@nick/party"]);
    expect(second.noFactsYet).toEqual([]);
    expect(second.next).toBeUndefined();
  });

  it("overlap ignores the framework's own kinds and never calls one shared name a match", async () => {
    // Every app keeps its conversations with the AI in the framework's own kind: never an overlap.
    expect(shapeOf(held("@a/x", people("X", {}), seed()).app).kinds.some((kind) => kind.supplied)).toBe(true);
    const universe = host([
      held("@neumo/crm", people("CRM", { email: { type: "email" }, phone: { type: "phone" } }), seed(...many)),
      held("@nick/club", people("Club", { email: { type: "email" }, phone: { type: "phone" } }), seed(...many)),
      held("@nick/party", people("Party", { rsvp: { type: "boolean" } }), seed(...many)),
    ]);
    const r = await answered(describeUniverse(universe, seatOf()));
    expect(r.overlap).toEqual([{ apps: ["@neumo/crm", "@nick/club"], kinds: [{ kind: "person", fields: ["name", "email", "phone"] }], records: "nearly-the-same" }]);
    expect(r.starts).toEqual(expect.arrayContaining([expect.objectContaining({ about: "near-identical", apps: ["@neumo/crm", "@nick/club"] })]));
    // Said by the apps' names, as a person knows them, never by their addresses (Graview HQ feature:f-graverse-legible).
    const [crm, club] = ["@neumo/crm", "@nick/club"].map((address) => r.apps.find((one) => one.app.address === address)!.app.name);
    expect(r.starts.find((one) => one.about === "near-identical")?.said).toBe(`${crm} and ${club} hold nearly the same records.`);
  });

  it("an app outside reach is never named, and an app the seat holds no seat in is listed with why", async () => {
    const universe = host([held("@nick/club", people("Club", {}), seed("Ada"), { seat: () => ({ refused: "Club is not shared with you." }) }), held("@nick/party", people("Party", {}), seed("Zed"))]);
    const r = await answered(describeUniverse(universe, seatOf()));
    const club = r.apps.find((one) => one.app.address === "@nick/club")!;
    expect(club.refused).toBe("Club is not shared with you.");
    expect(club.shape).toBeUndefined();
    expect(club.facts).toBeUndefined();
    expect(r.noFactsYet).toEqual([]);
  });

  it("is admitted before anything is read", async () => {
    const universe = host([held("@nick/party", people("Party", {}), seed("Zed"))], { admit: () => ({ refused: "This session reads one app only." }) });
    expect(await describeUniverse(universe, seatOf())).toEqual({ refused: "This session reads one app only." });
    expect(universe.recorded.asked).toEqual([]);
  });
});
