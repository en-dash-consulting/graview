import { appRoomFindings } from "../../rooms/findings.js";
import { appMentionFindings } from "../../rooms/mention-findings.js";
import { keptTalkIn } from "../../rooms/held.js";
import { documentOf } from "../../document/to-document.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/**
 * AN APP'S ROOMS, HELD TO THE DECLARATION (Graview HQ feature:f-chat-rooms):
 * `defineApp({ rooms })` is asked what a document's `rooms` is asked, in the
 * same words and codes (`room-*`). A document's are judged with its own
 * paths (`compileDocument`), so an app compiled from one is not asked twice.
 */
export function checkRooms<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  if (documentOf(app)) return;
  for (const finding of appRoomFindings(app as never, keptTalkIn(ctx.held))) {
    add({
      severity: finding.severity,
      code: finding.code,
      where: `defineApp(…).${finding.code.startsWith("ai-") ? "schema" : "rooms"}${finding.room === undefined ? "" : `["${finding.room}"]${finding.key ? `.${finding.key}` : ""}`}`,
      message: finding.message,
      fix: finding.fix,
    });
  }
  // The kinds chat may name (Graview HQ feature:f-mention-any-marked-kind-and-act-as): `mention-kind-unlabeled`, `persona-*`.
  for (const finding of appMentionFindings(app as never)) {
    add({ severity: finding.severity, code: finding.code, where: `defineNode("${finding.kind}")${finding.key === "label" ? ".label" : `.${finding.key}`}`, message: finding.message, fix: finding.fix });
  }
}
