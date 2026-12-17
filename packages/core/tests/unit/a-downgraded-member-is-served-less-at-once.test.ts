import { describe, expect, it } from "vitest";
import { logSeenBy, redact, seatLens, type AnySchema, type Operation, type Principal, type Store } from "../../src/index.js";
import { readLinkedRecord } from "../../src/linked.js";
import { answerSeenBy } from "../../src/seat.js";
import { search } from "../../src/search.js";
import { ADA, BO, servedOf, STAFF, workspaces } from "../support/workspaces.js";

/**
 * A DOWNGRADED MEMBER IS SERVED LESS AT ONCE (Graview HQ
 * feature:f-sights-say-a-control-plane). What a seat sees by a role held in
 * a record is read from a membership somebody else writes, so an op on the
 * membership moves the seat's sight of records it never touches. Ada owns
 * North and is shown its invitation; the moment her role is lowered, her
 * membership set aside, removed, or handed to somebody else, every surface
 * she reads by — her graph and its counts, a single record, a search, a
 * read from another app, an answer, the log as kept from before and as
 * served fresh — keeps the invitation from her.
 */

/** What redacting the whole log afresh serves the seat. */
const fresh = (store: Store<AnySchema>, seat: Principal): Operation[] => redact(store.log.all(), seatLens(store, seat));

/** Ada served her log once, so what is kept from her next is judged against a served log kept from before. */
function served(): Store<AnySchema> {
  const store = workspaces();
  store.apply({ name: "edit-workspace-invitation", args: { id: "inv:north", email: "cy@north.example" } }, { author: ADA });
  expect(JSON.stringify(logSeenBy(store, ADA))).toContain("north.example");
  expect(servedOf(store, ADA, "workspace-invitation")).toEqual(["inv:north"]);
  return store;
}

/** Every surface keeps North's invitation from Ada. */
function keptFromAda(store: Store<AnySchema>): void {
  expect(servedOf(store, ADA, "workspace-invitation")).toEqual([]);
  expect(store.seenBy(ADA).graph.count("workspace-invitation")).toBe(0);
  expect(store.sees(ADA, "inv:north")).toBe(false);
  expect(search(store, "north", { principal: ADA }).hits.flatMap((hit) => ("id" in hit ? [hit.id] : []))).not.toContain("inv:north");
  expect(readLinkedRecord(store, { address: "workspaces", kind: "workspace-invitation", id: "inv:north" }, ADA)).toBeNull();
  const kept = logSeenBy(store, ADA);
  expect(kept).toEqual(fresh(store, ADA));
  expect(JSON.stringify(kept)).not.toContain("north.example");
}

describe("a member whose role in a workspace is lowered", () => {
  it("is kept from what the role showed at once", () => {
    const store = served();
    const made = store.apply({ name: "edit-workspace-member", args: { id: "wm:ada-north", role: "member" } }, { author: STAFF });
    keptFromAda(store);
    expect(JSON.stringify(answerSeenBy(store, ADA, made))).not.toContain("north.example");
    // Still a member: the workspace itself stays hers.
    expect(servedOf(store, ADA, "workspace")).toEqual(["workspace:north", "workspace:south"]);
  });

  it("whose membership is set aside", () => {
    const store = served();
    store.apply({ name: "archive-workspace-member", args: { id: "wm:ada-north" } }, { author: STAFF });
    keptFromAda(store);
    expect(servedOf(store, ADA, "workspace")).toEqual(["workspace:south"]);
  });

  it("whose membership is removed", () => {
    const store = served();
    store.apply({ name: "remove-workspace-member", args: { id: "wm:ada-north" } }, { author: STAFF });
    keptFromAda(store);
  });

  it("whose membership is handed to somebody else", () => {
    const store = served();
    store.receive([
      {
        id: "op-hand",
        seq: store.log.length,
        batch: "batch:hand",
        author: { kind: "human", id: "account:staff", roles: ["staff"] },
        intent: "hand the membership to Bo",
        mutation: null,
        primitives: [
          { op: "remove-edge", edge: { from: "wm:ada-north", kind: "memberAccount", to: "account:ada" } },
          { op: "add-edge", edge: { from: "wm:ada-north", kind: "memberAccount", to: "account:bo" } },
        ],
        inverse: [],
        reads: [],
        writes: [],
        at: "2026-12-17T00:00:00.000Z",
      } as Operation,
    ]);
    keptFromAda(store);
    expect(servedOf(store, BO, "workspace-invitation")).toEqual(["inv:north", "inv:south"]);
  });

  it("and is served it again once the role is given back", () => {
    const store = served();
    store.apply({ name: "edit-workspace-member", args: { id: "wm:ada-north", role: "member" } }, { author: STAFF });
    keptFromAda(store);
    store.apply({ name: "edit-workspace-member", args: { id: "wm:ada-north", role: "admin" } }, { author: STAFF });
    expect(servedOf(store, ADA, "workspace-invitation")).toEqual(["inv:north"]);
    const kept = logSeenBy(store, ADA);
    expect(kept).toEqual(fresh(store, ADA));
    expect(JSON.stringify(kept)).toContain("north.example");
  });
});
