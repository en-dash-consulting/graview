import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, z, type AnySchema, type GraviewApp } from "../../src/index.js";
import { describeApp } from "../../src/check.js";
import { generateAgentsMd, generateLlmsTxt } from "../../src/cli/docs.js";
import { THIS_BUILD } from "../../src/conformance/index.js";

/*
 * AN APP DESCRIBED AS A SEAT NAMES THE ROOMS IT MAY USE (Graview HQ
 * feature:f-rooms-offered-per-seat-everywhere): `describeApp(app, { as })`
 * says the rooms that seat may read or post in (`roomsOpenTo`), as its
 * `post-message` offers them, and no other; asked as nobody, every room.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const rooms = { household: { title: "Household" }, keepers: { title: "Keepers", read: ["keeper"] } };
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms }) as GraviewApp<AnySchema>;

/** The rooms a description names, by address word, in its rooms section. */
const roomsSaid = (text: string): string[] => {
  const section = text.split("\n## ").find((one) => one.startsWith("Where its people talk")) ?? "";
  return [...section.matchAll(/^ {2}([\w-]+) — "/gm)].map((match) => match[1]!);
};

describe("a surface that knows no seat", () => {
  it("offers post-message's room as plain words, naming no room", () => {
    const hidden = defineApp({ name: "hidden", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms: { "back-office": { title: "Back office", read: ["keeper"] } } }) as GraviewApp<AnySchema>;
    for (const text of [generateAgentsMd(hidden), generateLlmsTxt(hidden), JSON.stringify(THIS_BUILD.toolSchemas(hidden))]) expect(text).not.toMatch(/back.office/i);
    expect((THIS_BUILD.toolSchemas(hidden)["post-message"] as { properties: Record<string, { enum?: unknown }> }).properties["room"]?.enum).toBeUndefined();
  });
});

describe("describeApp's rooms", () => {
  it("names every room asked as nobody", () => {
    expect(roomsSaid(describeApp(app))).toEqual(["household", "keepers"]);
  });

  it("names only the rooms a seat may use, asked as that seat", () => {
    expect(roomsSaid(describeApp(app, { as: { kind: "human", roles: ["member"] } }))).toEqual(["household"]);
    expect(roomsSaid(describeApp(app, { as: { kind: "human", roles: ["keeper"] } }))).toEqual(["household", "keepers"]);
  });

  it("says nothing of a room to a seat that may use none", () => {
    const closed = defineApp({ name: "closed", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms: { "back-office": { title: "Back office", read: ["keeper"] } } }) as GraviewApp<AnySchema>;
    const told = describeApp(closed, { as: { kind: "human", roles: ["member"] } });
    expect(told).not.toMatch(/back.office/i);
    expect(describeApp(closed, { as: { kind: "human", roles: ["keeper"] } })).toContain("back-office");
  });
});
