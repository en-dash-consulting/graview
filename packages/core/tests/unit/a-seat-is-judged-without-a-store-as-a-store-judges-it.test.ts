import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { compileDocumentWithoutCheck } from "../../src/document/index.js";
import { seatJudgment } from "../../src/revisions/policy-views.js";
import { VISITOR_SEAT } from "../../src/views/seen-by-role.js";
import { declaredRolesOf } from "../../src/views/roles-list.js";

/*
 * A SEAT IS JUDGED WITHOUT A STORE AS A STORE JUDGES IT (Graview HQ
 * feature:f-composer-without-the-store). The views a change to the policy
 * breaks are judged from the policy and the sight alone (`seatJudgment`),
 * so the composer carries no store. What it says a seat may call and is
 * kept from is what a store with no records says (`permittedMutations`,
 * `kindsKeptFrom`), for every role of every fixture that declares a policy,
 * a visitor and a seat with no role.
 */
const fixtures = resolve(import.meta.dirname, "../document/fixtures");
const apps = readdirSync(fixtures)
  .filter((file) => file.endsWith(".gdd.json"))
  .flatMap((file) => {
    const compiled = compileDocumentWithoutCheck(JSON.parse(readFileSync(resolve(fixtures, file), "utf8")));
    return compiled.ok && compiled.app.policy ? [[file, compiled.app as GraviewApp<AnySchema>] as const] : [];
  });

const seatOf = (role: string | undefined): Principal =>
  role === undefined ? { kind: "human", id: "role~none", roles: [] } : role === VISITOR_SEAT ? { kind: "visitor", id: "visitor~judged", roles: [VISITOR_SEAT] } : { kind: "human", id: `role~${role}`, roles: [role] };

describe("a seat judged without a store", () => {
  it("is asked of fixtures with a policy, a sight and people among them", () => {
    expect(apps.length).toBeGreaterThan(10);
    expect(apps.some(([, app]) => (app.policy?.sees?.length ?? 0) > 0)).toBe(true);
    expect(apps.some(([, app]) => app.schema.definitions.some((definition) => definition.people))).toBe(true);
  });

  for (const [file, app] of apps) {
    it(`offers and keeps from each seat of ${file} what a store with no records does`, () => {
      const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
      const judged = seatJudgment(app);
      expect(judged.acts.map((mutation) => mutation.name).sort()).toEqual(store.allMutations().map((mutation) => mutation.name).sort());
      for (const role of [undefined, VISITOR_SEAT, ...declaredRolesOf(app)]) {
        const seat = seatOf(role);
        expect(judged.offered(seat).map((mutation) => mutation.name).sort(), `${role ?? "no role"} may call`).toEqual(store.permittedMutations(seat).map((mutation) => mutation.name).sort());
        expect([...judged.kept(seat)].sort(), `${role ?? "no role"} is kept from`).toEqual([...store.kindsKeptFrom(seat)].sort());
      }
      // The seat a host serves every signed-out visitor as, naming the visitor behind it.
      const signedOut: Principal = { kind: "human", id: "visitor~judged", roles: [VISITOR_SEAT], shared: true, visitorKey: "judged" };
      expect(judged.offered(signedOut).map((mutation) => mutation.name).sort(), "a signed-out visitor may call").toEqual(store.permittedMutations(signedOut).map((mutation) => mutation.name).sort());
    });
  }
});
