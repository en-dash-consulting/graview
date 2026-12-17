import { describe, expect, it } from "vitest";
import { ADA, BO, servedOf, STAFF, workspaces } from "../support/workspaces.js";

/**
 * AN ARCHIVED APP IS ITS OWNERS' ALONE (Graview HQ
 * feature:f-sights-say-a-control-plane). Any member sees a live app; once
 * it is archived, only a member whose role in that app is owner does. The
 * role is read from the membership that joins the person to that one app,
 * so owning one app says nothing about the next.
 */
describe("an archived app", () => {
  it("is shown to its owner, and a live one to any of its members", () => {
    const store = workspaces();
    expect(servedOf(store, ADA, "app")).toEqual(["app:north-live", "app:north-old", "app:south"]);
    expect(servedOf(store, BO, "app")).toEqual([]);
    expect(servedOf(store, STAFF, "app")).toHaveLength(3);
  });

  it("leaves a member who is not its owner once it is archived", () => {
    const store = workspaces();
    store.apply({ name: "edit-app", args: { id: "app:south", status: "archived" } }, { author: STAFF });
    expect(servedOf(store, ADA, "app")).toEqual(["app:north-live", "app:north-old"]);
    expect(store.sees(ADA, "app:south")).toBe(false);
  });

  it("is kept from its owner once their membership is set aside", () => {
    const store = workspaces();
    store.apply({ name: "archive-app-member", args: { id: "am:ada-north-old" } }, { author: STAFF });
    expect(servedOf(store, ADA, "app")).toEqual(["app:north-live", "app:south"]);
  });

  it("and once their membership is removed", () => {
    const store = workspaces();
    store.apply({ name: "remove-app-member", args: { id: "am:ada-north-old" } }, { author: STAFF });
    expect(store.sees(ADA, "app:north-old")).toBe(false);
  });
});
