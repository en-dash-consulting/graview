import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument, describeApp } from "../../src/check.js";
import { Store, type AnySchema, type Principal } from "../../src/index.js";

/*
 * `graview describe --as` JUDGES ACTS AS THE STORE DOES: the acts it says
 * a seat may run are the ones a store with no records offers that seat —
 * a derived edit by the acts it rides, a grant to everyone by whom it
 * reaches — not a second reading of the grants of its own.
 */

const board = JSON.parse(readFileSync(new URL("../document/fixtures/idea-board.gdd.json", import.meta.url), "utf8"));
const compiled = compileDocument(board);
if (!compiled.ok) throw new Error("the idea board does not compile");
const app = compiled.app;
const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy! });

const counted = (as: { readonly kind: "human"; readonly id: string; readonly roles: readonly string[] }): number => {
  const line = describeApp(app as never, { as }).split("\n").find((one) => one.includes("acts permitted"));
  return Number(/: (\d+) of \d+ acts permitted/.exec(line ?? "")?.[1]);
};

describe("graview describe, asked as a seat", () => {
  it("counts the acts a store offers that seat, derived edits among them", () => {
    const ann: Principal = { kind: "human", id: "ann", roles: [] };
    const offered = store.permittedMutations(ann).map((one) => one.name);
    expect(offered).toContain("edit-idea");
    expect(counted({ kind: "human", id: "ann", roles: [] })).toBe(offered.length);
  });
});
