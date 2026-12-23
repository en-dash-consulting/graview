import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { compileDocument } from "../../src/check.js";
import { declarationSeenBy } from "../../src/declaration-seen.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/**
 * EVERY SEAT'S DECLARATION OF EVERY FIXTURE COMPILES: the documents the
 * tests keep, each with a policy that keeps something from somebody, handed
 * as each role, the seat signed-out visitors share and each role on the
 * link, compile — so a page handed any of them draws.
 */
const dir = join(__dirname, "../document/fixtures");
const files = readdirSync(dir, { recursive: true })
  .map(String)
  .filter((file) => file.endsWith(".json"))
  .sort();

describe("every seat's declaration of every fixture", () => {
  it("compiles", () => {
    const failed: string[] = [];
    let judged = 0;
    for (const file of files) {
      const document = JSON.parse(readFileSync(join(dir, file), "utf8"));
      const compiled = compileDocument(document);
      if (!compiled.ok) continue;
      const app = compiled.app as GraviewApp<AnySchema>;
      if (!app.policy?.sees?.length) continue;
      const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy });
      const roles = app.policy.roles ?? [];
      const seats: Principal[] = [{ kind: "human", id: "anonymous", roles: [], shared: true }, ...roles.map((role) => ({ kind: "human" as const, id: "user:sam", roles: [role] })), ...roles.map((role) => ({ kind: "human" as const, id: "user:lin", roles: [role], linkVisitor: true }))];
      for (const seat of seats) {
        judged += 1;
        const again = compileDocument(declarationSeenBy(document, store, seat));
        if (!again.ok) failed.push(`${file} as ${JSON.stringify(seat)}: ${again.findings.map((finding) => finding.message).join(" ")}`);
      }
    }
    expect(judged).toBeGreaterThan(50);
    expect(failed).toEqual([]);
  });
});

describe("a visitor's form", () => {
  it("is handed to its visitor with its act and the kind it makes, and compiles", async () => {
    const { formVisitor } = await import("../../src/forms.js");
    const rsvp = JSON.parse(readFileSync(join(dir, "rsvp.gdd.json"), "utf8"));
    const withNotes = { ...rsvp, kinds: { ...rsvp.kinds, note: { noun: "note", plural: "notes", label: "{text}", fields: { text: { type: "string", required: true } } } }, acts: { ...rsvp.acts, "add-note": { title: "Add a note", creates: "note" } }, policy: { ...rsvp.policy, sees: [{ roles: ["host"], kinds: ["guest", "table", "note"] }] } };
    const compiled = compileDocument(withNotes);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
    const handed = declarationSeenBy(withNotes, store, formVisitor(app, "rsvp", "form:one")) as unknown as { kinds: object; acts: object; forms?: Record<string, unknown> };
    expect(Object.keys(handed.kinds)).toEqual(["guest"]);
    expect(Object.keys(handed.acts)).toEqual(["add-guest"]);
    expect(Object.keys(handed.forms ?? {})).toEqual(["rsvp"]);
    const again = compileDocument(handed);
    expect(again.ok, JSON.stringify(again.ok ? [] : again.findings)).toBe(true);
  });
});
