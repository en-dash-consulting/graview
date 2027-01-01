import { describe, expect, it } from "vitest";
import { SERVING } from "../../../core/src/serving-part.js";

/*
 * A place drawn as static HTML, or for a fixed screen, is drawn on a host
 * for whichever seat it names: each loads what serves every seat
 * (`@graview/core/serving`), as `@graview/pages/found` does.
 */
describe("a place drawn on a host", () => {
  it("loads what serves every seat, as static HTML", async () => {
    expect(SERVING.present ?? SERVING.busy).toBeUndefined();
    await import("../../src/static.js");
    expect(SERVING.present).toBeDefined();
    expect(SERVING.busy).toBeDefined();
  });
});
