import { describe, expect, it } from "vitest";
import { actedInMemory, actedThroughPort, DISTANCE_GUEST, distanceStores, stepKind } from "../../src/storage/conformance-acts.js";
import { MOST_SIGHT_ASKS } from "../../src/permissions/sight.js";
import { askedOnce, askedWithin } from "../../src/permissions/conditions/named.js";
import { memoryPort } from "../../src/storage/memory.js";

/*
 * A RECORD FAR DOWN A CHAIN OF FOLLOWS IS ANSWERED AS ONE NOBODY HOLDS. A
 * record a seat sees only by `follows`, step by step from one it sees by
 * itself, is judged within `MOST_SIGHT_ASKS` asks; one further down is not
 * shown, seen or not, and an act on it is refused in the words an id nobody
 * holds is refused, in memory and through a port alike.
 */

const without = (said: string, id: string): string => said.replaceAll(id, "");

describe("a chain of follows five thousand records long", () => {
  const depth = 5000;
  const stores = distanceStores(memoryPort(), depth);
  const name = `rename-${stepKind(depth)}`;
  const act = (where: "memory" | "port", id: string): string =>
    where === "memory" ? actedInMemory(stores, name, { id, title: "taken" }) : actedThroughPort(stores, name, { id, title: "taken" });

  it("is judged, and a record at its end answered as an id nobody holds, in memory and through the port", () => {
    for (const where of ["memory", "port"] as const) {
      const nobody = act(where, `step${depth}_nobody`);
      expect(nobody).toMatch(/^MissingRecordError/);
      for (const side of ["seen", "hidden"]) expect(without(act(where, `step${depth}_${side}`), `step${depth}_${side}`)).toBe(without(nobody, `step${depth}_nobody`));
    }
    expect(act("memory", `step${depth}_seen`)).toBe(act("port", `step${depth}_seen`));
  });

  it("is read by the seat, showing what lies within the bound and none past it", () => {
    const view = stores.memory.seenBy(DISTANCE_GUEST).graph;
    expect(view.getNode("step100_seen")).toBeDefined();
    expect(view.getNode("step100_hidden")).toBeUndefined();
    expect(view.getNode(`step${depth}_seen`)).toBeUndefined();
    expect(view.getNode(`step${depth}_hidden`)).toBeUndefined();
  });
});

describe("a chain of follows within the bound", () => {
  // A step this far down is asked of in turn by itself, each step above it, its task and its project: within the bound.
  const depth = MOST_SIGHT_ASKS - 6;

  it("acts on a record the seat sees at its end, in memory and through the port, and refuses one it may not see as an id nobody holds", () => {
    const stores = distanceStores(memoryPort(), depth);
    const name = `rename-${stepKind(depth)}`;
    expect(actedInMemory(stores, name, { id: `step${depth}_seen`, title: "far" })).toBe("ok");
    expect(actedThroughPort(stores, name, { id: `step${depth}_seen`, title: "far" })).toBe("ok");
    const nobody = actedThroughPort(stores, name, { id: `step${depth}_nobody`, title: "taken" });
    expect(without(actedInMemory(stores, name, { id: `step${depth}_hidden`, title: "taken" }), `step${depth}_hidden`)).toBe(without(nobody, `step${depth}_nobody`));
    expect(without(actedThroughPort(stores, name, { id: `step${depth}_hidden`, title: "taken" }), `step${depth}_hidden`)).toBe(without(nobody, `step${depth}_nobody`));
  });
});

describe("a record asked of by two paths in one judgment", () => {
  it("is answered by the shorter, whichever path is walked first", () => {
    // Each ask one step further down; the record is seen by what lies twenty steps below it.
    const chain = (steps: number, then: () => boolean): boolean => (steps === 0 ? then() : askedWithin(() => chain(steps - 1, then)));
    const record = () => askedOnce("the record", () => chain(20, () => true));
    const answers: boolean[] = [];
    askedOnce("the judgment", () => {
      answers.push(chain(MOST_SIGHT_ASKS - 10, record), chain(2, record));
      return true;
    });
    expect(answers).toEqual([false, true]);
  });
});
