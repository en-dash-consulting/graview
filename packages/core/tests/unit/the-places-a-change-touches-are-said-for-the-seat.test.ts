import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AnySchema, GraviewApp, Principal } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { placesTouched } from "../../src/revisions.js";

/*
 * THE PLACES A CHANGE TOUCHES ARE SAID FOR THE SEAT (Graview HQ
 * feature:f-places-touched-by-seat). An act's answer named every place that
 * draws what it touched, so a client was told "These appear on Crew board"
 * of a lens kept to the crew. Handed the seat, the answer names only the
 * places and views that seat is drawn.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocument(
  {
    ...tasks,
    roles: ["crew", "client"],
    policy: { grants: [{ roles: ["crew"], mutations: "*" }], sees: [{ roles: ["crew", "client"], kinds: ["task", "person"] }] },
    views: {
      ...tasks.views,
      items: [
        { id: "crew-board", draws: "columns", title: "Crew board", bindings: { task: { column: "status" } }, roles: ["crew"] },
        { id: "client-board", draws: "columns", title: "Client board", bindings: { task: { column: "status" } }, roles: ["client"] },
      ],
    },
    pages: {},
  },
  { today: () => "2026-12-06" },
);
if (!compiled.ok) throw new Error("the crew's tasks did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const added = { primitives: [{ op: "add-node" as const, node: { id: "t9", kind: "task", name: "Load the van" } as never }] };
const crewView = { name: "crew-week", title: "Crew week", attach: "task", cardinality: "many" as const, roles: ["crew"] };
const crewHome = { name: "crew-home", title: "Home", attach: "home", cardinality: "many" as const, reads: { kinds: ["task"] }, roles: ["crew"] };

const CREW: Principal = { kind: "human", id: "p1", roles: ["crew"] };
const CLIENT: Principal = { kind: "human", id: "p2", roles: ["client"] };

describe("the places a change touches, said for a seat", () => {
  it("leaves out a lens and a view said for roles the seat holds none of, in the places and the sentence", () => {
    const touched = placesTouched(app, [added], { views: [crewView, crewHome], principal: CLIENT });
    expect(touched.places.map((place) => [place.title, place.view ?? null])).toEqual([
      ["Home", null],
      ["Client board", null],
      ["Tasks", null],
    ]);
    expect(touched.text).toBe("These appear on Home, Client board and Tasks.");
    expect(touched.text).not.toMatch(/Crew/);
  });

  it("names a lens and a view the seat holds a role of", () => {
    const touched = placesTouched(app, [added], { views: [crewView, crewHome], principal: CREW });
    expect(touched.places.map((place) => [place.title, place.view ?? null])).toEqual([
      ["Home", "crew-home"],
      ["Crew board", null],
      ["Crew week", "crew-week"],
      ["Tasks", null],
    ]);
    expect(touched.text).toMatch(/^These appear on Home, Crew board, Crew week and Tasks\. Home is drawn by a view \(crew-home\)/);
  });

  it("answers without a seat as it did before: every place named", () => {
    const touched = placesTouched(app, [added], { views: [crewView, crewHome] });
    expect(touched.places.map((place) => place.title)).toEqual(["Home", "Crew board", "Client board", "Crew week", "Tasks"]);
  });
});
