import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffDocuments, editDocument, readDocument, upgradeDocument, type GraviewDocument } from "../../src/document/index.js";
import { VISITOR_UNDECLARED } from "../../src/document/policy-words.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { declaredRolesOf } from "../../src/views/seen-by-role.js";
import { rolesOf } from "../../src/permissions/policy.js";
import { documentRoomFindings } from "../../src/rooms/findings.js";

/**
 * A GRANT TO VISITORS ADDS NO ROLE (Graview HQ
 * feature:f-visitor-grant-is-not-a-role). A visitor is whoever never joined
 * the app, not a role a member holds: `add-grant` to `["visitor"]` used to
 * push "visitor" into the app's declared roles and say "A visitor is a new
 * role.", so a host listing the declared roles to offer a member offered
 * "visitor". The grant leaves the roles alone and is said as a grant to
 * visitors; removing it, and the checker, still work.
 */
const santa = readDocument(JSON.parse(readFileSync(new URL("./fixtures/secret-santa.gdd.json", import.meta.url), "utf8"))).document!;

function edited(document: GraviewDocument, edits: readonly unknown[]) {
  const outcome = editDocument(document, edits);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
  return outcome;
}

/** The document compiled, or the reason it was refused. */
function compiledApp(document: GraviewDocument) {
  const made = compileDocument(document);
  if (!made.ok) throw new Error(made.findings.map((finding) => `${finding.path}: ${finding.message}`).join("\n"));
  return made;
}

describe("a grant to visitors adds no role", () => {
  it("leaves the app's declared roles as they were", () => {
    const outcome = edited(santa, [{ op: "add-grant", roles: ["visitor"], mutations: ["draw"] }]);
    expect(outcome.document.roles).toEqual(santa.roles);
    expect(outcome.document.policy!.grants.at(-1)).toEqual({ roles: ["visitor"], mutations: ["draw"] });
  });

  it("adds the other roles a grant names beside visitors, and not visitors", () => {
    const outcome = edited(santa, [{ op: "add-grant", roles: ["visitor", "elf"], mutations: ["draw"] }]);
    expect(outcome.document.roles).toEqual([...santa.roles!, "elf"]);
  });

  it("is said as a grant to visitors, in the edit and in the diff alike", () => {
    const outcome = edited(santa, [{ op: "add-grant", roles: ["visitor"], mutations: ["draw"] }]);
    expect(outcome.said).toEqual(['Visitors (people who never joined) may "Draw a match".']);
    expect(diffDocuments(santa, outcome.document).sentences).toEqual(outcome.said);
  });

  it("is removed by what it says, and the roles stay as they were", () => {
    const added = edited(santa, [{ op: "add-grant", roles: ["visitor"], mutations: ["draw"] }]).document;
    const removed = edited(added, [{ op: "remove-grant", roles: ["visitor"], mutations: ["draw"] }]);
    expect(removed.document.policy).toEqual(santa.policy);
    expect(removed.document.roles).toEqual(santa.roles);
    expect(removed.said).toEqual(['The grant is removed that said visitors (people who never joined) may "Draw a match".']);
  });

  it("a sight to visitors adds no role either", () => {
    const outcome = edited(santa, [{ op: "add-sight", roles: ["visitor"], kinds: ["participant"] }]);
    expect(outcome.document.roles).toEqual(santa.roles);
  });

  it("checks clean, its act reachable by visitors though the declared roles never name them", () => {
    // The organizer runs only what it names, so the act a visitor is granted is reachable by the visitor alone.
    const outcome = edited(santa, [
      { op: "add-act", act: "wave", title: "Wave", on: "participant", sets: {} },
      { op: "remove-grant", roles: ["organizer"], mutations: "*" },
      { op: "add-grant", roles: ["organizer"], mutations: ["add-participant", "draw"] },
      { op: "add-grant", roles: ["visitor"], mutations: ["wave"] },
    ]);
    const compiled = compiledApp(outcome.document);
    const codes = checkApp(compiled.app).findings.map((finding) => finding.code);
    expect(codes).not.toContain("mutation-unreachable-by-any-role");
    expect(codes).not.toContain("role-visitor-declared");
    expect(declaredRolesOf({ policy: compiled.app.policy })).toContain("visitor");
  });

  it("is judged as the visitor it names, though the declared roles never name them", () => {
    expect(rolesOf({ roles: ["owner"], grants: [{ roles: ["visitor"], mutations: ["rsvp"] }] })).toEqual(["owner", "visitor"]);
    expect(rolesOf({ roles: ["owner"], grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["visitor"], kinds: ["event"] }] })).toEqual(["owner", "visitor"]);
    expect(rolesOf({ roles: ["owner"], grants: [{ roles: "*", mutations: ["rsvp"], visitors: true }] })).toEqual(["owner"]);
    // Participants seen by members alone: a visitor granted the draw can never give one, and the checker says so.
    const outcome = edited(santa, [
      { op: "remove-sight", roles: "*", kinds: ["participant"] },
      { op: "add-sight", roles: ["organizer", "participant"], kinds: ["participant"] },
      { op: "add-grant", roles: ["visitor"], mutations: ["draw"] },
    ]);
    expect(outcome.document.roles).toEqual(santa.roles);
    const compiled = compiledApp(outcome.document);
    const hidden = checkApp(compiled.app).findings.find((finding) => finding.code === "act-reads-hidden-kind" && finding.message.includes('"visitor"'));
    expect(hidden?.message).toContain('"draw" asks for participant records');
  });

  it("lets a document's room name the visitors a grant names, as the roles it knows", () => {
    const room = { kinds: {}, roles: ["host"], policy: { grants: [{ roles: ["host"], mutations: "*" as const }, { roles: ["visitor"], mutations: ["rsvp"] }] } };
    expect(documentRoomFindings({ ...room, rooms: { lobby: { title: "Lobby", read: ["host", "visitor"] } } }).filter((finding) => finding.code === "room-role-unknown")).toEqual([]);
    expect(documentRoomFindings({ ...room, rooms: { lobby: { title: "Lobby", read: ["guest"] } } }).map((finding) => finding.code)).toContain("room-role-unknown");
  });

  it("the checker warns where a declaration in code declares visitor among its roles (role-visitor-declared)", () => {
    const { app } = compiledApp(santa);
    // As defineApp declares it: the policy's roles, with no document behind them.
    const inCode = { ...app, policy: { ...app.policy!, roles: [...app.policy!.roles!, "visitor"] } };
    delete (inCode as { document?: unknown }).document;
    const finding = checkApp(inCode as typeof app).findings.find((one) => one.code === "role-visitor-declared");
    expect(finding).toMatchObject({ severity: "warning" });
  });
});

describe("a stored document that declares visitor among its roles", () => {
  const stored = (): GraviewDocument => ({ ...structuredClone(santa), roles: [...santa.roles!, "visitor"], policy: { ...structuredClone(santa.policy!), grants: [...santa.policy!.grants, { roles: ["visitor"], mutations: ["draw"] }] } });

  it("is read with visitor taken out of its roles, in any format, and says where it was", () => {
    const up = upgradeDocument(stored());
    expect((up.document as GraviewDocument).roles).toEqual(santa.roles);
    expect(up.undeclared).toEqual(["roles.2"]);
    expect(up.from).toBeUndefined();
    expect(upgradeDocument(santa).undeclared).toBeUndefined();
    expect(upgradeDocument(santa).document).toBe(santa);
  });

  it("compiles where a room names visitors and only a sight names them too", () => {
    const document = { ...structuredClone(santa), roles: [...santa.roles!, "visitor"], policy: { ...structuredClone(santa.policy!), sees: [...santa.policy!.sees!, { roles: ["visitor"], kinds: ["participant"] }] }, rooms: { lobby: { title: "Lobby", read: ["organizer", "visitor"] } } } as GraviewDocument;
    const { app } = compiledApp(document);
    expect(app.policy!.roles).toEqual(santa.roles);
  });

  it("compiles with no role-visitor-declared, its visitor grant judged as before", () => {
    const { app } = compiledApp(stored());
    expect(app.policy!.roles).toEqual(santa.roles);
    expect(rolesOf(app.policy!)).toEqual([...santa.roles!, "visitor"]);
    expect(checkApp(app).findings.map((finding) => finding.code)).not.toContain("role-visitor-declared");
  });

  it("is written without it by the next edit, which says so, and the diff says nothing of it", () => {
    const before = stored();
    const outcome = edited(before, [{ op: "add-grant", roles: ["participant"], mutations: ["draw"] }]);
    expect(outcome.document.roles).toEqual(santa.roles);
    expect(outcome.said[0]).toBe(VISITOR_UNDECLARED);
    expect(diffDocuments(before, outcome.document).sentences).toEqual(['A participant may "Draw a match".']);
  });
});

describe("visitors, said", () => {
  it("a sight to visitors says they see it", () => {
    expect(edited(santa, [{ op: "add-sight", roles: ["visitor"], kinds: ["participant"] }]).said).toEqual(["Visitors (people who never joined) see participants."]);
  });

  it("a grant to visitors and a role says visitors last, in the same voice", () => {
    expect(edited(santa, [{ op: "add-grant", roles: ["visitor", "elf"], mutations: ["draw"] }]).said).toEqual(["An elf is a new role.", 'An elf or visitors (people who never joined) may "Draw a match".']);
    expect(edited(santa, [{ op: "add-sight", roles: ["visitor", "organizer"], kinds: ["participant"] }]).said).toEqual(["An organizer or visitors (people who never joined) see participants."]);
  });
});
