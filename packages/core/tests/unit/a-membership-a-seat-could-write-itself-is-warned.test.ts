import { describe, expect, it } from "vitest";
import { checkApp } from "../../src/check.js";
import { workspacesApp, WORKSPACES } from "../support/workspaces.js";

/**
 * A MEMBERSHIP A SEAT COULD WRITE ITSELF IS WARNED (Graview HQ
 * feature:f-sights-say-a-control-plane). A sight held in a record shows
 * what a membership record says, and membership records are written by
 * somebody. Where a role the sight is for may also make one, bring one
 * back, change its role or point it at another record or person, anyone
 * holding the role could name themselves and be shown what it shows:
 * `graview check` says so, naming the act, and says nothing where only
 * another role keeps the members.
 */
const withGrant = (mutations: readonly string[]) => {
  const doc = structuredClone(WORKSPACES);
  doc.policy.grants.push({ roles: ["person"], mutations: [...mutations], kinds: ["workspace-member"] } as never);
  return workspacesApp(doc);
};
const warned = (app: ReturnType<typeof workspacesApp>) => checkApp(app).findings.filter((finding) => finding.code === "membership-self-granted");

describe("a membership a seat could write itself", () => {
  it("is not warned where only another role keeps the members", () => {
    expect(warned(workspacesApp())).toEqual([]);
  });

  it("is warned where a role the sight is for may change a membership's role", () => {
    const found = warned(withGrant(["edit-workspace-member"]));
    expect(found).toHaveLength(1);
    expect(found[0]!.severity).toBe("warning");
    expect(found[0]!.message).toContain('"edit-workspace-member"');
    expect(found[0]!.message).toContain("could name themselves");
  });

  it("is warned where it may point a membership at another person or record, or bring one back", () => {
    for (const act of ["connect-workspace-member-member-account", "connect-workspace-member-member-workspace", "unarchive-workspace-member"]) expect(warned(withGrant([act])).map((finding) => finding.message).join(" "), act).toContain(`"${act}"`);
  });

  it("is not warned for an act that changes nothing a membership grants by", () => {
    expect(warned(withGrant(["archive-workspace-member", "remove-workspace-member"]))).toEqual([]);
  });
});
