import { z } from "zod";
import { describe, expect, it } from "vitest";
import { checkApp } from "../../src/check.js";
import { createSchema, defineApp, defineMutation, defineNode, nodeRef, type Grant, type Policy, type Sight } from "../../src/index.js";

/**
 * THE CHECKER NAMES EXACTLY THE ACTS THAT WIDEN A SEAT'S SIGHT (Graview HQ
 * feature:f-sight-sharp-edges-after-0-3-4). A sight that shows a record
 * while another record reaches it, or while a membership names the seat,
 * can be widened by whoever may write that other record. `graview check`
 * warns of each act a role the sight is for may run that can do so —
 * making one, bringing one back, linking one, changing what its own sight
 * reads, or joining a membership to a record or a person from either end —
 * and of no other act: never one that links a relation of the same name on
 * another kind. It says when an act reads records of a kind a role sees
 * only some of, and when the kind a membership is read from is one the
 * host keeps, which the app never holds.
 */
const PERSON = defineNode("person", { fields: z.object({ name: z.string() }), people: true });
const TEAM = defineNode("team", { fields: z.object({ name: z.string() }) });
const MEMBER = defineNode("member", { fields: z.object({ name: z.string(), role: z.string().optional() }), edges: { team: { to: ["team"], cardinality: "one" }, who: { to: ["person"], cardinality: "one" } } });
const APP = defineNode("app", { fields: z.object({ name: z.string() }) });
const GRANT = defineNode("grant", { fields: z.object({ name: z.string(), expiresAt: z.string().optional(), note: z.string().optional() }), edges: { grantFor: { to: ["app"], cardinality: "many" } } });
// Another kind with a relation of the same name, and one whose relation to a team is called what a membership's is.
const VOUCHER = defineNode("voucher", { fields: z.object({ name: z.string() }), edges: { grantFor: { to: ["app"], cardinality: "many" } } });
const PROJECT = defineNode("project", { fields: z.object({ name: z.string() }), edges: { team: { to: ["team"], cardinality: "one" } } });
const SCHEMA = createSchema([PERSON, TEAM, MEMBER, APP, GRANT, VOUCHER, PROJECT]);

const ADD_GRANT = defineMutation("add-grant", { input: z.object({ name: z.string() }), creates: ["grant"], apply() {} });
// Joins a membership to the team it stands on: an act on the team, never on the membership.
const ENROLL = defineMutation("enroll", { input: z.object({ team: nodeRef(["team"]), member: nodeRef(["member"]) }), subject: { kinds: ["team"], arg: "team" }, connects: ["team"], apply() {} });
// Joins a project to its team: the project's own relation, which only shares a membership's name.
const STAFF_PROJECT = defineMutation("staff-project", { input: z.object({ project: nodeRef(["project"]), team: nodeRef(["team"]) }), subject: { kinds: ["project"], arg: "project" }, connects: ["team"], apply() {} });
const MUTATIONS = [ADD_GRANT, ENROLL, STAFF_PROJECT];

const LIVE: Sight = { name: "live-grant", roles: ["user"], kinds: ["grant"], where: { field: "expiresAt", after: "now" } };
const REACHED: Sight = { roles: ["user"], kinds: ["app"], reachedFrom: { kind: "grant", relation: "grantFor", seenBy: ["live-grant"] } };
const STAFF: Grant = { roles: ["staff"], mutations: "*" };

const app = (grants: readonly Grant[], sees: readonly Sight[] = [LIVE, REACHED], extra: Partial<Policy> = {}, schema = SCHEMA) =>
  defineApp({ name: "Sights", schema, mutations: MUTATIONS as never, policy: { roles: ["user", "staff"], grants: [STAFF, ...grants], sees: [{ roles: ["staff"], kinds: ["person", "team", "member", "app", "grant", "voucher", "project"] }, ...sees], ...extra } as Policy });

const findings = (made: ReturnType<typeof app>, code: string) => checkApp(made).findings.filter((finding) => finding.code === code);
const named = (made: ReturnType<typeof app>, code: string) => findings(made, code).map((finding) => finding.message).join(" ");

describe("the warning that a role could reach a record into its own sight", () => {
  const user = (mutations: readonly string[], more: Partial<Grant> = {}): Grant => ({ roles: ["user"], mutations: [...mutations], ...more });

  it("names an act that changes what the reaching record's own sight reads", () => {
    expect(named(app([user(["edit-grant"])]), "reached-from-self-granted")).toContain('"edit-grant"');
  });

  it("names an act that makes, brings back or links the reaching record", () => {
    for (const act of ["add-grant", "unarchive-grant", "connect-grant-grant-for"]) expect(named(app([user([act])]), "reached-from-self-granted"), act).toContain(`"${act}"`);
  });

  it("names an act a grant held in a record lets the role run", () => {
    const held = app([user(["edit-grant"], { heldIn: {} })], [LIVE, REACHED], { memberships: [{ kind: "member", of: "team", person: "who", role: "role" }] });
    expect(named(held, "reached-from-self-granted")).toContain('"edit-grant"');
  });

  it("never names an act that links a relation of the same name on another kind, or one that reads nothing the sight reads", () => {
    expect(findings(app([user(["connect-voucher-grant-for"])]), "reached-from-self-granted")).toEqual([]);
    expect(findings(app([user(["archive-grant", "remove-grant"])]), "reached-from-self-granted")).toEqual([]);
    // A field no sight of the reaching kind reads widens nothing.
    const notes = app([user(["edit-grant"])], [{ name: "live-grant", roles: ["user"], kinds: ["grant"] }, REACHED]);
    expect(named(notes, "reached-from-self-granted")).not.toContain('"edit-grant"');
  });
});

describe("the warning that a role could write itself a membership", () => {
  const sees: readonly Sight[] = [{ roles: ["user"], kinds: ["team"], heldIn: {} }];
  const memberships: Policy["memberships"] = [{ kind: "member", of: "team", person: "who", role: "role" }];

  it("names an act that joins a membership to a record from the record's end", () => {
    expect(named(app([{ roles: ["user"], mutations: ["enroll"] }], sees, { memberships }), "membership-self-granted")).toContain('"enroll"');
  });

  it("never names an act that links a relation of the membership's name on another kind", () => {
    expect(findings(app([{ roles: ["user"], mutations: ["staff-project", "connect-project-team"] }], sees, { memberships }), "membership-self-granted")).toEqual([]);
  });
});

describe("an act that reads records a role sees only some of", () => {
  const COUNT = defineMutation("count-grants", { input: z.object({ app: nodeRef(["app"]) }), subject: { kinds: ["app"], arg: "app" }, reads: ["grant"], apply() {} });
  const counting = (sees: readonly Sight[]) =>
    defineApp({ name: "Counts", schema: SCHEMA, mutations: [COUNT] as never, policy: { roles: ["user"], grants: [{ roles: ["user"], mutations: "*" }], sees: [{ roles: ["user"], kinds: ["app"] }, ...sees] } as Policy });

  it("is said to read only those it sees, not every one", () => {
    const said = findings(counting([LIVE]), "act-reads-hidden-kind");
    expect(said).toHaveLength(1);
    expect(said[0]!.message).toContain("only some");
  });

  it("is not said where the role sees every one", () => {
    expect(findings(counting([{ roles: ["user"], kinds: ["grant"] }]), "act-reads-hidden-kind")).toEqual([]);
  });
});

describe("a membership kind the host keeps", () => {
  it("is said to hold no role the app can read", () => {
    const KEPT = defineNode("member", { host: "members", fields: z.object({ name: z.string(), role: z.string().optional() }), edges: { team: { to: ["team"], cardinality: "one" }, who: { to: ["person"], cardinality: "one" } } } as never);
    const schema = createSchema([PERSON, TEAM, KEPT, APP, GRANT, VOUCHER, PROJECT]);
    const memberships: Policy["memberships"] = [{ kind: "member", of: "team", person: "who", role: "role" }];
    const kept = app([], [{ roles: ["user"], kinds: ["team"], heldIn: {} }], { memberships }, schema as never);
    expect(findings(kept, "membership-kept-by-host")).toHaveLength(1);
    expect(findings(app([], [{ roles: ["user"], kinds: ["team"], heldIn: {} }], { memberships }), "membership-kept-by-host")).toEqual([]);
  });
});
