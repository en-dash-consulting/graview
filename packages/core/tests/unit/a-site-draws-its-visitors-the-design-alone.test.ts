import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { siteFaceFor, SITE_VISITOR_WITHOUT, type Principal } from "../../src/index.js";

/**
 * Graview HQ feature:f-site-starter-and-site-mode. An app whose home is a
 * public website says so once, `pages.site`, and every face that draws it
 * reads the same answer for a seat: a visitor is drawn the design alone —
 * no bar, Find, way back or trail, and no theme stylesheet — and a member
 * keeps the app's face.
 */
const owner: Principal = { kind: "human", id: "owner", roles: ["owner"] };
const visitor: Principal = { kind: "visitor", id: "visitor", roles: ["visitor"] };
const anonymous: Principal = { kind: "human", id: "anyone", roles: ["viewer"], shared: true };
const site = { site: { desk: "/desk", mark: true } };

describe("siteFaceFor", () => {
  it("draws an app that declares no site as it always was, for anybody", () => {
    expect(siteFaceFor({}, undefined)).toEqual({ site: false, visitor: false, without: [], themed: true });
  });

  it("draws a visitor, nobody signed in and the one shared seat the design alone, with the corner mark to the desk", () => {
    for (const seat of [visitor, undefined, anonymous]) {
      expect(siteFaceFor(site, seat)).toEqual({ site: true, visitor: true, without: [...SITE_VISITOR_WITHOUT], themed: false, mark: { href: "/desk" }, desk: "/desk" });
    }
  });

  it("keeps a member's face whole, and an agent's where it acts with a member's role", () => {
    expect(siteFaceFor(site, owner)).toEqual({ site: true, visitor: false, without: [], themed: true, desk: "/desk" });
    expect(siteFaceFor(site, { kind: "agent", id: "a", onBehalfOf: owner }).visitor).toBe(false);
    expect(siteFaceFor(site, { kind: "agent", id: "a", roles: ["owner"], onBehalfOf: owner }).visitor).toBe(false);
    expect(siteFaceFor(site, { kind: "system", id: "s" }).visitor).toBe(false);
  });

  it("draws the design alone to an agent holding no role for its member, to a visitor seat acting for a member, and to a member's role on a shared link", () => {
    expect(siteFaceFor(site, { kind: "agent", id: "a", roles: [], onBehalfOf: owner }).visitor).toBe(true);
    expect(siteFaceFor(site, { ...visitor, onBehalfOf: owner }).visitor).toBe(true);
    expect(siteFaceFor(site, { ...owner, linkVisitor: true }).visitor).toBe(true);
  });

  it("names its members by role where it says them, and keeps the theme on a visitor's page where it asks", () => {
    const named = { site: { members: ["realtor"], theme: true } };
    expect(siteFaceFor(named, owner).visitor).toBe(true);
    expect(siteFaceFor(named, { kind: "human", id: "r", roles: ["realtor"] }).visitor).toBe(false);
    expect(siteFaceFor(named, visitor).themed).toBe(true);
    // No desk said, no mark to link to it.
    expect(siteFaceFor({ site: { mark: true } }, visitor).mark).toBeUndefined();
  });
});

describe("pages.site in a document", () => {
  const document = (site: unknown) => ({
    format: "graview-document",
    formatVersion: 2,
    name: "Harbor Homes",
    kinds: { listing: { label: "{name}", description: "A home for sale.", fields: { name: { type: "string", required: true } } } },
    acts: { "add-listing": { title: "Add a listing", description: "Put a home on the site.", creates: "listing" } },
    roles: ["owner", "visitor"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }] },
    pages: { site },
  });

  it("compiles, and the compiled app carries it for a host to read", () => {
    const compiled = compileDocument(document({ desk: "/desk", mark: true, members: ["owner"] }));
    expect(compiled.ok).toBe(true);
    if (compiled.ok) expect(siteFaceFor(compiled.app.pages, visitor).mark).toEqual({ href: "/desk" });
  });

  it("refuses a desk that is not an address on the site", () => {
    expect(compileDocument(document({ desk: "desk" })).ok).toBe(false);
  });

  it("says a member role nobody holds", () => {
    const compiled = compileDocument(document({ members: ["realtor"] }));
    if (!compiled.ok) throw new Error("does not compile");
    expect(checkApp(compiled.app).findings.map((finding) => finding.code)).toContain("site-member-role-unknown");
  });
});
