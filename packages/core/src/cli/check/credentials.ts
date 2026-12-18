import { derivedVia } from "../../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../../mutations/types.js";
import { permits, rolesOf } from "../../permissions/policy.js";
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
 * make itself one.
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
