import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { editDocument } from "../../src/document/edit.js";
import { sightSentence } from "../../src/document/policy-words.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import { rolesHeld } from "../../src/seat.js";
import { ADA, BO, STAFF, workspaces, workspacesApp, WORKSPACES } from "../support/workspaces.js";

/**
 * A DOCUMENT SAYS WHO HOLDS WHICH ROLE IN A RECORD (Graview HQ
 * feature:f-sights-say-a-control-plane). A joining kind declares what it is
 * — `membership: { of, person, role }` — and a sight or a grant asks for it
 * with `heldIn`. `graview check` holds each to what the document declares
 * and says the edit that fixes it; the edits add, change and take one away
 * in words; and a host reads the roles a seat holds in a record the same
 * way (`rolesHeld`).
 */
type Doc = typeof WORKSPACES;
const changed = (change: (doc: Doc) => void): Doc => {
  const doc = structuredClone(WORKSPACES);
  change(doc);
  return doc;
};
const codes = (doc: unknown) => compileDocument(doc).findings.map((finding) => finding.code.replace(/^check:/, ""));
const sightCalled = (doc: Doc, name: string) => doc.policy.sees.find((sight) => sight.name === name)! as Doc["policy"]["sees"][number] & { heldIn: Record<string, unknown> };

describe("a role held in a record", () => {
  it("compiles where every membership and every heldIn is whole", () => {
    expect(compileDocument(WORKSPACES).ok).toBe(true);
    expect(workspacesApp().policy?.memberships).toEqual([
      { kind: "workspace-member", of: "memberWorkspace", person: "memberAccount", role: "role" },
      { kind: "app-member", of: "seatApp", person: "seatAccount", role: "role" },
    ]);
  });

  it("is read by a host as the roles a seat holds in a record", () => {
    const store = workspaces();
    expect(rolesHeld(store, ADA, "workspace:north")).toEqual(["owner"]);
    expect(rolesHeld(store, ADA, "workspace:south")).toEqual(["member"]);
    expect(rolesHeld(store, BO, "workspace:north")).toEqual([]);
    expect(rolesHeld(store, { kind: "agent", id: "agent:helper", onBehalfOf: ADA }, "app:south")).toEqual(["viewer"]);
    store.apply({ name: "archive-workspace-member", args: { id: "wm:ada-north" } }, { author: STAFF });
    expect(rolesHeld(store, ADA, "workspace:north")).toEqual([]);
    expect(rolesHeld(store, ADA, "workspace:nowhere")).toEqual([]);
  });

  describe("graview check", () => {
    it("holds a membership to a relation of one, the people, and a role field", () => {
      expect(codes(changed((doc) => (doc.kinds["workspace-member"].edges.memberWorkspace = { to: ["workspace"] } as never)))).toContain("membership-of-not-one");
      expect(codes(changed((doc) => (doc.kinds["workspace-member"].membership.person = "memberWorkspace")))).toContain("membership-person-misses-people");
      expect(codes(changed((doc) => (doc.kinds["workspace-member"].membership.role = "rank")))).toContain("membership-role-not-a-field");
    });

    it("holds a sight's heldIn to a membership kind of what it judges", () => {
      const none = changed((doc) => delete (doc.kinds["workspace-member"] as { membership?: unknown }).membership);
      expect(codes(none)).toContain("sight-held-in-no-membership");
      // The fix it says: set the membership again.
      const fixed = editDocument(none as unknown as GraviewDocument, [{ op: "set-membership", kind: "workspace-member", membership: { of: "memberWorkspace", person: "memberAccount", role: "role" } }]);
      expect(fixed.ok).toBe(true);
      if (fixed.ok) expect(codes(fixed.document)).not.toContain("sight-held-in-no-membership");
    });

    it("refuses a role an enum role can never hold", () => {
      const odd = changed((doc) => (sightCalled(doc, "invitations").heldIn = { through: "invitedToWorkspace", as: ["owner", "boss"] }));
      const found = compileDocument(odd).findings.find((finding) => finding.code.endsWith("sight-held-in-unknown-role"));
      expect(found?.message).toContain('"boss"');
      expect(found?.fix).toContain('["owner"]');
    });

    it("reads one hop and no further", () => {
      const far = changed((doc) => (sightCalled(doc, "invitations").heldIn = { through: "email" }));
      expect(codes(far)).toContain("sight-held-in-two-hops");
    });

    it("asks a sight to name the membership where two are of the same kind, and is content once it does", () => {
      const two = changed((doc) => {
        (doc.kinds as Record<string, unknown>)["workspace-guest"] = {
          membership: { of: "guestOf", person: "guest" },
          fields: { note: { type: "string" } },
          edges: { guestOf: { to: ["workspace"], cardinality: "one" }, guest: { to: ["account"], cardinality: "one" } },
        };
        doc.policy.sees.push({ roles: ["staff"], kinds: ["workspace-guest"] } as never);
      });
      expect(codes(two)).toContain("membership-ambiguous");
      const named = structuredClone(two);
      for (const sight of named.policy.sees as { heldIn?: Record<string, unknown>; kinds: string[] }[]) if (sight.heldIn && (sight.kinds.includes("workspace") || sight.kinds.includes("workspace-member") || sight.kinds.includes("workspace-invitation"))) sight.heldIn = { ...sight.heldIn, by: "workspace-member" };
      named.policy.grants[1] = { ...named.policy.grants[1]!, heldIn: { ...named.policy.grants[1]!.heldIn!, by: "workspace-member" } } as never;
      expect(codes(named)).not.toContain("membership-ambiguous");
    });

    it("holds a grant's heldIn alike, over the kinds it is on", () => {
      expect(codes(changed((doc) => (doc.policy.grants[1] = { ...doc.policy.grants[1]!, heldIn: { through: "nowhere" } } as never)))).toContain("grant-held-in-two-hops");
      expect(codes(changed((doc) => delete (doc.policy.grants[1] as { kinds?: unknown }).kinds))).toContain("grant-held-in-no-kinds");
    });
  });

  describe("the edits", () => {
    it("say a membership set and taken away, and refuse taking one away a sight still reads", () => {
      const taken = editDocument(WORKSPACES as unknown as GraviewDocument, [{ op: "set-membership", kind: "app-member", membership: null }]);
      expect(taken.ok).toBe(false);
      if (!taken.ok) expect(taken.findings.map((finding) => finding.code)).toContain("sight-held-in-no-membership");
      const plain = changed((doc) => {
        doc.policy.sees = doc.policy.sees.filter((sight) => !sight.kinds.some((kind) => kind === "app" || kind === "app-member"));
        doc.policy.grants = doc.policy.grants.filter((grant) => !grant.mutations.includes("edit-app"));
        doc.policy.sees.push({ roles: ["person"], kinds: ["app", "app-member"] } as never);
      });
      const gone = editDocument(plain as unknown as GraviewDocument, [{ op: "set-membership", kind: "app-member", membership: null }]);
      expect(gone.ok).toBe(true);
      if (gone.ok) expect(gone.said.join(" ")).toContain("no longer says who holds a role");
      const back = gone.ok ? editDocument(gone.document, [{ op: "set-membership", kind: "app-member", membership: { of: "seatApp", person: "seatAccount", role: "role" } }]) : gone;
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.said.join(" ")).toContain("says who holds which role in an app");
    });

    it("refuse a membership whose person is not one of the people", () => {
      const wrong = editDocument(WORKSPACES as unknown as GraviewDocument, [{ op: "set-membership", kind: "workspace-member", membership: { of: "memberWorkspace", person: "memberWorkspace" } }]);
      expect(wrong.ok).toBe(false);
      if (!wrong.ok) expect(wrong.findings[0]!.code).toBe("membership-person-misses-people");
    });

    it("add a sight held in a record, said in words, and take it away by what it says", () => {
      const sight = { roles: ["person"], kinds: ["app"], heldIn: { through: "inWorkspace", as: ["owner", "admin"] } };
      const added = editDocument(WORKSPACES as unknown as GraviewDocument, [{ op: "add-sight", ...sight }]);
      expect(added.ok).toBe(true);
      if (!added.ok) return;
      expect(added.said.join(" ")).toContain("only those where they are an owner or an admin of the workspace");
      const removed = editDocument(added.document, [{ op: "remove-sight", ...sight, heldIn: { as: ["admin", "owner"], through: "inWorkspace" } }]);
      expect(removed.ok).toBe(true);
      const odd = editDocument(WORKSPACES as unknown as GraviewDocument, [{ op: "add-sight", roles: ["person"], kinds: ["app"], heldIn: { as: ["boss"] } }]);
      expect(odd.ok).toBe(false);
      if (!odd.ok) expect(odd.findings[0]!.code).toBe("sight-held-in-unknown-role");
    });

    it("add a grant held in a record, and refuse one that reads no membership", () => {
      const grant = { roles: ["person"], mutations: ["remove-app"], kinds: ["app"], heldIn: { as: ["owner"] } };
      const added = editDocument(WORKSPACES as unknown as GraviewDocument, [{ op: "add-grant", ...grant }]);
      expect(added.ok).toBe(true);
      if (added.ok) expect(added.said.join(" ")).toContain("only on those they are an owner of");
      const none = editDocument(WORKSPACES as unknown as GraviewDocument, [{ op: "add-grant", roles: ["person"], mutations: ["edit-account"], kinds: ["account"], heldIn: {} }]);
      expect(none.ok).toBe(false);
      if (!none.ok) expect(none.findings[0]!.code).toBe("grant-held-in-no-membership");
    });
  });

  it("is said in words where the policy is said", () => {
    expect(sightSentence(WORKSPACES as unknown as GraviewDocument, sightCalled(WORKSPACES, "invitations") as never)).toBe(
      "A person sees workspace invitations, only those where they are an owner or an admin of the workspace \"invitedToWorkspace\" names.",
    );
    expect(sightSentence(WORKSPACES as unknown as GraviewDocument, sightCalled(WORKSPACES, "archived-owner") as never)).toContain("only those they are an owner of");
  });
});
