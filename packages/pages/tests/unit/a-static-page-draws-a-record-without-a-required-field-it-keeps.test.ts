import "@graview/core/field-sight";
import { defineApp } from "@graview/core";
import { describe, expect, it } from "vitest";
import { renderPlace, renderSite } from "../../src/static.js";
import { member, MUTATIONS, policy, schema, visitor, world } from "../../../core/tests/support/kept-billing.js";

/**
 * A STATIC PAGE DRAWS A RECORD WITHOUT A REQUIRED FIELD ITS VIEWER MAY NOT
 * SEE (Graview HQ feature:f-sights-say-a-control-plane). Every workspace
 * needs a billing contact, and a visitor is shown only its name and slug:
 * the visitor's printed list, the workspace's own page and the whole app
 * as one file draw the workspace, and no billing contact — the same page
 * whatever the contact is.
 */
const app = defineApp({ name: "directory", schema, mutations: MUTATIONS, policy });
const page = (billing: string, at: string, viewer = visitor) => renderPlace(world(billing), app, at, { viewer, today: "2026-12-16" }).html;

describe("a static page under a sight that keeps a required field", () => {
  it("draws the workspace for the visitor, on its kind's list and its own page, with no billing contact", () => {
    for (const at of ["/workspaces", "/workspaces/workspace%3Aacme"]) {
      expect(page("bill@acme.test", at)).toContain("Acme Co");
      expect(page("bill@acme.test", at)).not.toMatch(/acme\.test/);
      expect(page("bill@acme.test", at)).toBe(page("one@else.test", at));
    }
  });

  it("draws the whole app as one file without it", () => {
    const site = (billing: string) => renderSite(world(billing), app, { viewer: visitor, today: "2026-12-16" }).html;
    expect(site("bill@acme.test")).toContain("Acme Co");
    expect(site("bill@acme.test")).not.toMatch(/acme\.test/);
    expect(site("bill@acme.test")).toBe(site("one@else.test"));
  });

  it("draws it for the member", () => {
    expect(page("bill@acme.test", "/workspaces/workspace%3Aacme", member)).toContain("bill@acme.test");
  });
});
