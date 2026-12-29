import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffDocuments, editDocument, readDocument, type GraviewDocument } from "../../src/document/index.js";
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

  it("the checker warns where visitor is declared as one of the app's roles (role-visitor-declared)", () => {
    const compiled = compiledApp({ ...structuredClone(santa), roles: [...santa.roles!, "visitor"] });
    const finding = checkApp(compiled.app).findings.find((one) => one.code === "role-visitor-declared");
    expect(finding).toMatchObject({ severity: "warning", where: "roles" });
  });
});
