import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { describePlace } from "../../src/describe.js";
import type { DescribedHostView } from "../../src/document/described.js";

/**
 * DESCRIBE_PLACE NAMES THE VIEW THAT DRAWS THE HOME (Graview HQ
 * feature:f-home-view-draws-on-an-empty-app).
 *
 * A view the host keeps of the home is the home's body on the routed face,
 * with records and without: a design says its own empty state. So the home
 * is described as that view — `drawnBy: "view:<name>"`, its part said — never
 * as the derived home's "Nothing here yet." on an empty app, nor as the
 * blocks the declaration writes once there are records.
 */
const fixtures = resolve(import.meta.dirname, "../document/fixtures");
const compiled = compileDocument(JSON.parse(readFileSync(resolve(fixtures, "lifelogics.gdd.json"), "utf8")), { today: () => "2026-10-05" });
if (!compiled.ok) throw new Error("lifelogics did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const seed = JSON.parse(readFileSync(resolve(fixtures, "lifelogics.seed.json"), "utf8"));
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };

const store = (snapshot: unknown) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: snapshot as never });
const front: DescribedHostView = { name: "front", attach: "home", cardinality: "many", parts: [{ t: "text", text: "Welcome in." }] };

describe("describe_place and a home a host's view draws", () => {
  it("names the view on an app with no records, not the derived home's way in", () => {
    const said = describePlace(store({ nodes: [], edges: [] }), owner, "home", { app, views: [front] });
    expect(said.ok).toBe(true);
    if (!said.ok) return;
    expect(said.description.drawnBy).toBe("view:front");
    expect(said.description.parts).toContainEqual(expect.objectContaining({ t: "view", name: "front" }));
    expect(said.description.text).not.toContain("Nothing here yet.");
  });

  it("names the view once there are records, not the home's blocks", () => {
    const said = describePlace(store(seed), owner, "home", { app, views: [front] });
    expect(said.ok).toBe(true);
    if (!said.ok) return;
    expect(said.description.drawnBy).toBe("view:front");
    expect(said.description.parts).toContainEqual(expect.objectContaining({ t: "view", name: "front" }));
  });

  it("still says the home's blocks where no view of the host's draws it, and the way in on an empty app", () => {
    const kinds = describePlace(store(seed), owner, "home", { app, views: [{ name: "plan", attach: "offer", cardinality: "many" }] });
    expect(kinds.ok && kinds.description.drawnBy).toBe("blocks");
    const empty = describePlace(store({ nodes: [], edges: [] }), owner, "home", { app });
    expect(empty.ok && empty.description.drawnBy).toBe("derived");
  });

  it("says the home a seat is drawn where the view is said for roles it holds none of", () => {
    const said = describePlace(store(seed), owner, "home", { app, views: [{ ...front, roles: ["partner"] }] });
    expect(said.ok && said.description.drawnBy).toBe("blocks");
  });

  it("passes over a view somebody hid, as the page does, for the one before it or the home's own blocks", () => {
    const hidden = { ...front, name: "later", hidden: true };
    const before = describePlace(store(seed), owner, "home", { app, views: [front, hidden] });
    expect(before.ok && before.description.drawnBy).toBe("view:front");
    const none = describePlace(store(seed), owner, "home", { app, views: [hidden] });
    expect(none.ok && none.description.drawnBy).toBe("blocks");
  });
});
