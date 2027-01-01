import { describe, expect, it } from "vitest";
import { SERVING } from "../../../core/src/serving-part.js";

/*
 * `graview view check --seats` runs a view as the seat signed-out visitors
 * share where the policy names one (`seatsOfPolicy`): the command loads
 * what serves such a seat (`@graview/core/serving`), as a host does.
 */
describe("graview view check", () => {
  it("loads what serves every seat it runs a view as", async () => {
    expect(SERVING.present ?? SERVING.busy).toBeUndefined();
    await import("../../src/cli.js");
    expect(SERVING.present).toBeDefined();
    expect(SERVING.busy).toBeDefined();
  }, 60_000);
});
