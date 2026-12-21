import { derivedVia } from "../../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../../mutations/types.js";
import { permits, rolesOf } from "../../permissions/policy.js";
import { testsOf } from "../../permissions/conditions/types.js";
import type { Sight } from "../../permissions/types.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";
import { THEMSELVES } from "./people.js";

/*
 * WHAT A SIGHT ASKS OF A SEAT'S CREDENTIAL, AS A POLICY IN CODE SAYS IT
 * (Graview HQ feature:f-principal-names-its-grant). A host names the one
 * record a request was let in by (`Principal.credential`), of a kind the
 * policy holds as a credential (`Policy.credentials`); any other is no
 * credential, so a sight that asks of one of another kind shows nothing.
 * Said as errors: a credential kind the app does not have
 * (`credential-kind-unknown`), a sight asking of a kind that is none
 * (`sight-credential-not-a-credential`). And, a warning, a role such a
 * sight is for that may make or change a record of the credential's kind
 * (`credential-self-granted`): it could keep its own credential live, or
 * make itself one. And, a warning, a `whileCredential` held by a sight
 * of the credential that tests none of its fields (`credential-sight-never-ends`,
 * Graview HQ feature:f-credential-follow-ups): unsaid, `seenBy` counts any
 * sight of the kind, so one with no `where` or `unless` keeps the
 * credential seen however it is revoked or however long ago it ran out.
 */

/** The credential kinds a sight asks of, each with the key that asks. */
function credentialsAsked(sight: Sight): readonly { readonly kind: string; readonly key: string }[] {
  const out: { kind: string; key: string }[] = [];
  if (sight.credential !== undefined) for (const kind of sight.kinds) out.push({ kind, key: "credential" });
  if (sight.whileCredential !== undefined && typeof sight.whileCredential.kind === "string") out.push({ kind: sight.whileCredential.kind, key: "whileCredential.kind" });
  if (sight.reachedFrom?.credential !== undefined && typeof sight.reachedFrom.kind === "string") out.push({ kind: sight.reachedFrom.kind, key: "reachedFrom.credential" });
  return out;
}

/** Whether an act makes, brings back or changes a record of a kind: what a seat could keep its own credential live by. */
function changesKind(mutation: AnyMutationDefinition<AnySchema>, kind: string): boolean {
  if ((mutation.creates as readonly string[] | undefined)?.includes(kind)) return true;
  const derived = mutation.derived;
  if (derived?.kind === kind && derived.act !== "remove" && derived.act !== "archive") return true;
  const onKind = mutation.subject !== undefined && (mutation.subject.kinds === "*" || (mutation.subject.kinds as readonly string[]).includes(kind));
  if (onKind && ((mutation.writes ?? []).length > 0 || (mutation.connects ?? []).length > 0)) return true;
  return (mutation.writesOther?.[kind] ?? []).length > 0;
}

/** How a sight is named in a finding: by its name, or by where it stands. */
const sightCalled = (sight: Sight, at: number): string => (sight.name !== undefined ? `"${sight.name}"` : `policy.sees.${at}`);

/** The sights a `whileCredential` is held by — the ones `seenBy` names, or any of the kind — that test none of the credential's fields. */
function neverEnding(sights: readonly Sight[], carrying: number, holding: { readonly kind: string; readonly seenBy?: readonly string[] }): readonly string[] {
  const out: string[] = [];
  sights.forEach((one, at) => {
    // The sight that carries the whileCredential never holds itself: judging it asks of the credential once.
    if (at === carrying || !one.kinds.includes(holding.kind)) return;
    if (holding.seenBy !== undefined && (one.name === undefined || !holding.seenBy.includes(one.name))) return;
    if (testsOf(one.where).length === 0 && testsOf(one.unless).length === 0) out.push(sightCalled(one, at));
  });
  return out;
}

export function checkCredentials<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, declaredMutations, mutations, add } = ctx;
  const policy = app.policy;
  if (!policy) return;
  const credentials = new Set(policy.credentials ?? []);
  for (const kind of credentials)
    if (!app.schema.tryDefinition(kind))
      add({ severity: "error", code: "credential-kind-unknown", where: "policy.credentials", message: `"${kind}" is not a kind the app declares, so no seat comes in on one.`, fix: "Name a kind the app declares, or take it out of policy.credentials." });
  const said = new Set<string>();
  (policy.sees ?? []).forEach((sight, at) => {
    const asked = credentialsAsked(sight);
    for (const { kind, key } of asked)
      if (!credentials.has(kind))
        add({ severity: "error", code: "sight-credential-not-a-credential", where: `policy.sees.${at}.${key}`, message: `The sight asks of the "${kind}" a seat came in on, and "${kind}" is not a kind a request is let in by (policy.credentials), so it shows nothing.`, fix: `Add "${kind}" to policy.credentials, or ask of a kind that is in it.` });
    const holding = sight.whileCredential;
    if (holding !== undefined && typeof holding.kind === "string" && credentials.has(holding.kind) && (holding.seenBy === undefined || Array.isArray(holding.seenBy))) {
      const endless = neverEnding(policy.sees ?? [], at, holding);
      if (endless.length > 0)
        add({
          severity: "warning",
          code: "credential-sight-never-ends",
          where: `policy.sees.${at}.whileCredential`,
          message: `The sight holds while the seat's "${holding.kind}" is seen, and ${endless.join(", ")} ${endless.length === 1 ? "shows it" : "show it"} with no where or unless test${holding.seenBy === undefined ? " (with no seenBy, any sight of the kind holds it)" : ""}, so ${/^[aeiou]/i.test(holding.kind) ? "an" : "a"} "${holding.kind}" revoked or run out is still seen and the sight still held: nothing on the record itself ends it but setting it aside.`,
          fix: `${holding.seenBy === undefined ? `Name in seenBy the sights of "${holding.kind}" that end it, or give ${endless.join(", ")} a test that does` : `Give ${endless.join(", ")} a test that ends it`}: where: [{ "field": "revokedAt", "empty": true }, { "field": "endsAt", "after": "now", "ifEmpty": true }], naming the kind's own fields.`,
        });
    }
    const roles = sight.roles === "*" ? [...rolesOf(policy)] : [...sight.roles];
    for (const kind of new Set(asked.map((one) => one.kind))) {
      if (!credentials.has(kind)) continue;
      for (const mutation of mutations.values()) {
        if (!changesKind(mutation as AnyMutationDefinition<AnySchema>, kind)) continue;
        const subjectKinds = mutation.subject && mutation.subject.kinds !== "*" ? (mutation.subject.kinds as readonly string[]) : [undefined];
        const via = derivedVia(app.schema, declaredMutations, mutation);
        for (const role of roles) {
          const key = `${kind}\u0000${mutation.name}\u0000${role}`;
          if (said.has(key) || !subjectKinds.some((one) => permits(policy, { kind: "human", id: "themselves", roles: [role] }, mutation.name, one, via, "themselves", undefined, THEMSELVES).ok)) continue;
          said.add(key);
          add({
            severity: "warning",
            code: "credential-self-granted",
            where: `policy.sees.${at}`,
            message: `${/^[aeiou]/i.test(role) ? "An" : "A"} "${role}" may run "${mutation.name}", which makes or changes a "${kind}" — the record a sight reads as the one the seat came in on — so it could keep its own credential live, or make itself one.`,
            fix: `Keep making and changing "${kind}" records to a role the sight is not for, or to the host's own seat.`,
          });
        }
      }
    }
  });
}
