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
 *
 * And a grant to `["*"]` is read as one to everybody, `"*"` (Graview HQ
 * feature:f-visitor-form-has-its-own-edit): the checker says everybody as
 * "*", and a list of it alone named a role nobody holds. A grant to "*"
 * reaches the app's members and a visitors' form's visitor, and people on
 * its link only where it says visitors, as "*" written so does. A sight to "*" is served
 * to people on the link too, so a sight's list is left as written, and
 * refused.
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
  /** Each declared role read as no role, by its path in the document handed (`roles.2`): "visitor", which is whoever never joined. A document's policy declares no roles of its own (`PolicySpec`). */
  readonly undeclared?: readonly string[];
}

/** The document with "visitor" taken out of its declared roles, and where it was; the one handed, untouched, where it declares none. */
function visitorUndeclared(doc: Record<string, unknown>): { readonly document: Record<string, unknown>; readonly undeclared: readonly string[] } {
  const roles = doc["roles"];
  if (!Array.isArray(roles) || !roles.includes(VISITOR_SEAT)) return { document: doc, undeclared: [] };
  const undeclared = roles.flatMap((role, index) => (role === VISITOR_SEAT ? [`roles.${index}`] : []));
  return { document: { ...doc, roles: roles.filter((role) => role !== VISITOR_SEAT) }, undeclared };
}

/** A grant's roles, `["*"]` read as `"*"`: the document handed, untouched, where none says it. */
function everybodyAsOne(doc: Record<string, unknown>): Record<string, unknown> {
  const policy = doc["policy"];
  if (!policy || typeof policy !== "object" || Array.isArray(policy)) return doc;
  const listed = (one: unknown): boolean => {
    const roles = one && typeof one === "object" ? (one as Record<string, unknown>)["roles"] : undefined;
    return Array.isArray(roles) && roles.length === 1 && roles[0] === "*";
  };
  const read = (list: unknown): unknown => (Array.isArray(list) && list.some(listed) ? list.map((one) => (listed(one) ? { ...(one as Record<string, unknown>), roles: "*" } : one)) : list);
  const grants = (policy as Record<string, unknown>)["grants"];
  const read2 = read(grants);
  return read2 === grants ? doc : { ...doc, policy: { ...(policy as Record<string, unknown>), grants: read2 } };
}

export function upgradeDocument(handed: unknown, upgrades: Readonly<Record<number, Upgrade>> = UPGRADES, target = FORMAT_VERSION): Upgraded {
  const { document: spelled, respelled } = respellDocument(handed);
  if (!spelled || typeof spelled !== "object" || Array.isArray(spelled)) return { document: spelled };
  const { document: doc, undeclared } = visitorUndeclared(everybodyAsOne(spelled as Record<string, unknown>));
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
