import { addressFindings } from "../../address-findings.js";
import { documentOf } from "../../document/to-document.js";
import { linkedRelations } from "../../schema/linked.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/**
 * THE ADDRESS AN APP CLAIMS (FR-243): `defineApp({ address })` is asked what
 * a document's `address` is asked, in the same words and codes
 * (`address-*`). A document's are judged with its own paths
 * (`compileDocument`), so an app compiled from one is not asked twice.
 */
export function checkAddress<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  if (documentOf(app) || app.address === undefined) return;
  const relations = (app.schema.kinds as readonly string[]).flatMap((kind) => [...linkedRelations(app.schema.tryDefinition(kind) as never)].map(([name, relation]) => ({ kind, name, relation })));
  for (const finding of addressFindings(app.address, relations, new Set(app.schema.kinds as readonly string[]))) {
    add({
      severity: finding.severity,
      code: finding.code,
      where: finding.kind === undefined ? "defineApp(…).address" : `defineNode("${finding.kind}").fields.${finding.relation}`,
      message: finding.message,
      fix: finding.fix,
    });
  }
}
