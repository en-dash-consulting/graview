import { normalizeAppAddress, parseAppAddress } from "./app-address.js";
import type { LinkedRelation } from "./schema/linked.js";

/*
 * WHAT `graview check` SAYS OF AN APP'S ADDRESS (FR-243), in one set of
 * words for `defineApp({ address })` and a document's `address`, each
 * located its own way by its caller. No address is no finding: an app that
 * never meets a hub checks as it always did.
 */

/** One thing an address, or a relation beside it, says that it cannot mean. */
export interface AddressFinding {
  readonly severity: "error" | "warning";
  readonly code: "address-shape" | "address-self";
  readonly message: string;
  readonly fix: string;
  /** For `address-self`: the kind and the relation that name this app. */
  readonly kind?: string;
  readonly relation?: string;
}

/** A relation to another app, where it is declared: its kind and its name. */
export interface AddressedRelation {
  readonly kind: string;
  readonly name: string;
  readonly relation: Pick<LinkedRelation, "address" | "kinds">;
}

/**
 * The findings for the address an app claims and the relations it declares
 * to other apps: `address-shape` (an error) when it is not `@<space>/<app>`,
 * with the address it should be; `address-self` (a warning) for a relation
 * that names this app by its own address, with the kind to name instead.
 */
export function addressFindings(address: unknown, relations: Iterable<AddressedRelation>, kinds: ReadonlySet<string> = new Set()): AddressFinding[] {
  if (address === undefined) return [];
  if (!parseAppAddress(address)) {
    const said = typeof address === "string" ? `"${address}"` : "given";
    const better = typeof address === "string" ? normalizeAppAddress(address) : undefined;
    return [
      {
        severity: "error",
        code: "address-shape",
        message: `The address ${said} this app claims is not @<space>/<app> in lower case letters, digits and dashes${better ? `; try "${better}"` : ""}. A host may still give the app an address of its own; this is the one the app asks for.`,
        fix: better ? `address: "${better}"` : `Write "@", the space, "/" and the app, like "@neumo/pricing", or leave the address out.`,
      },
    ];
  }
  const findings: AddressFinding[] = [];
  for (const { kind, name, relation } of relations) {
    // `@Neumo/Pricing/product` names this app as surely as `@neumo/pricing/product` does.
    if (relation.address !== address && normalizeAppAddress(relation.address) !== address) continue;
    const local = relation.kinds.join(" or ");
    const missing = relation.kinds.filter((far) => !kinds.has(far));
    findings.push({
      severity: "warning",
      code: "address-self",
      kind,
      relation: name,
      message: `Relation ${kind}.${name} names ${relation.kinds.map((far) => `"${relation.address}/${far}"`).join(" and ")}, which is this app; name "${local}" instead${missing.length > 0 ? `, which this app does not declare yet` : ""}.`,
      fix: `to: [${relation.kinds.map((far) => `"${far}"`).join(", ")}]`,
    });
  }
  return findings;
}
