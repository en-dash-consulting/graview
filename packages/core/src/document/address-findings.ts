import { addressFindings } from "../address-findings.js";
import { linkedRelationOfSpec } from "../schema/linked.js";
import type { Finding } from "./findings.js";
import type { GraviewDocument } from "./schema.js";

/**
 * A document's `address` (FR-243), judged in the checker's words at the
 * document's own paths: `address` for its shape, and the relation's `to`
 * for one that names this app by its own address.
 */
export function documentAddressFindings(document: GraviewDocument): Finding[] {
  const relations = Object.entries(document.kinds).flatMap(([kind, spec]) =>
    Object.entries(spec.edges ?? {}).flatMap(([name, edge]) => {
      const relation = linkedRelationOfSpec(edge);
      return relation ? [{ kind, name, relation }] : [];
    }),
  );
  return addressFindings(document.address, relations, new Set(Object.keys(document.kinds))).map((finding) => ({
    severity: finding.severity,
    code: finding.code,
    path: finding.kind === undefined ? "address" : `kinds.${finding.kind}.edges.${finding.relation}.to`,
    message: finding.message,
    // Said as the document writes it: `"address": "@neumo/pricing"`.
    fix: finding.fix.replace(/^address: /, '"address": '),
  }));
}
