import { respellDocument } from "./respell.js";
import { FORMAT, FORMAT_VERSION } from "./format.js";
import { upgradeToFormat2, type FoldedView, type UpgradeNotes } from "./upgrade-to-2.js";
import { VISITOR_SEAT } from "../visitor-seat.js";

export type { FoldedView, UpgradeNotes } from "./upgrade-to-2.js";

/*
 * DOCUMENT FORMAT UPGRADES (docs/operations.md §4).
 *
 * A stored document says which format it was written in. When the format
 * moves on, each step is a pure function from version n to n+1; reading an
 * older document runs the steps in order, and the host records the result
 * as a new version authored by the system — so an upgrade is
 * history like anything else, and can be compared and rolled back.
 *
 * Format 2 (0.3.0) says an app's views as one list, `views.items`: a kind's
 * list and every titled lens (`upgrade-to-2.ts`).
 *
 * READ, NOT WRITTEN. `compileDocument` upgrades what it is handed in memory,
 * every time: a stored format-1 document opens unmigrated and stays as it
 * was stored. A host moves an app by an explicit call — `upgradeDocument`
 * on the stored document, the result kept as one new version the system
 * authored — app by app, when it chooses, as 0.2.0's staged rollout did.
 * An edit (`editDocument`) is made in the current format, so the first
 * change to an unmoved app writes it in format 2 and says so (`upgraded`).
 *
 * Before any step, a key renamed within a format is read as its current
 * name (respell.ts, FR-134): 0.1.16 renamed a setting's `honored` (was `honoured`)
 * without moving the format, so a document of any version may say the old one.
 *
 * And "visitor" declared among the roles is read as no role, whatever the
 * version (Graview HQ feature:f-visitor-grant-is-not-a-role): a visitor is
 * whoever never joined, and `add-grant` to visitors declared it before
 * 0.4.13. A grant or a sight still names it, and is judged as it was.
 */

/** One step, n to n+1: the document it makes, and what it did that a person would want said in `notes` (a titled place folded into a kind's list). */
export type Upgrade = (document: Record<string, unknown>, notes?: UpgradeNotes) => Record<string, unknown>;

export const UPGRADES: Readonly<Record<number, Upgrade>> = { 1: upgradeToFormat2 };

export interface Upgraded {
  readonly document: unknown;
  /** The format version it was written in, when that was older. */
  readonly from?: number;
  /** Each key read as its current name, by its path in the document handed, when any was (FR-134). */
  readonly respelled?: readonly string[];
  /**
   * Each titled place the upgrade folded into a kind's list, where it
   * folded any: its title, the list it is now (by id) and the list's kind.
   * Its old address still lands (the list's `aliases`), and the list takes
   * its title; a host says these to whoever owns the app, as `editDocument`
   * says them in `said`.
   */
  readonly folded?: readonly FoldedView[];
  /** Each declared role read as no role, by its path in the document handed (`roles.2`): "visitor", which is whoever never joined. */
  readonly undeclared?: readonly string[];
}

/** The document with "visitor" taken out of its declared roles, and where it was; the one handed, untouched, where it declares none. */
function visitorUndeclared(doc: Record<string, unknown>): { readonly document: Record<string, unknown>; readonly undeclared: readonly string[] } {
  const undeclared: string[] = [];
  const without = (roles: unknown, at: string): unknown => {
    if (!Array.isArray(roles) || !roles.includes(VISITOR_SEAT)) return roles;
    roles.forEach((role, index) => role === VISITOR_SEAT && undeclared.push(`${at}.${index}`));
    return roles.filter((role) => role !== VISITOR_SEAT);
  };
  const roles = without(doc["roles"], "roles");
  const policy = doc["policy"];
  const policyRoles = policy && typeof policy === "object" && !Array.isArray(policy) ? without((policy as Record<string, unknown>)["roles"], "policy.roles") : undefined;
  if (undeclared.length === 0) return { document: doc, undeclared };
  return {
    document: {
      ...doc,
      ...(roles !== doc["roles"] ? { roles } : {}),
      ...(policyRoles !== undefined && policyRoles !== (policy as Record<string, unknown>)["roles"] ? { policy: { ...(policy as Record<string, unknown>), roles: policyRoles } } : {}),
    },
    undeclared,
  };
}

export function upgradeDocument(handed: unknown, upgrades: Readonly<Record<number, Upgrade>> = UPGRADES, target = FORMAT_VERSION): Upgraded {
  const { document: spelled, respelled } = respellDocument(handed);
  if (!spelled || typeof spelled !== "object" || Array.isArray(spelled)) return { document: spelled };
  const { document: doc, undeclared } = visitorUndeclared(spelled as Record<string, unknown>);
  const raw = doc;
  const said = { ...(respelled.length > 0 ? { respelled } : {}), ...(undeclared.length > 0 ? { undeclared } : {}) };
  if (doc["format"] !== FORMAT || typeof doc["formatVersion"] !== "number" || doc["formatVersion"] >= target) return { document: raw, ...said };
  const from = doc["formatVersion"] as number;
  let current: Record<string, unknown> = structuredClone(doc);
  const notes: UpgradeNotes = { folded: [] };
  for (let v = from; v < target; v++) {
    const step = upgrades[v];
    if (!step) throw new Error(`there is no upgrade from format ${v} to ${v + 1}`);
    current = { ...step(current, notes), formatVersion: v + 1 };
  }
  return { document: current, from, ...said, ...(notes.folded.length > 0 ? { folded: notes.folded } : {}) };
}
