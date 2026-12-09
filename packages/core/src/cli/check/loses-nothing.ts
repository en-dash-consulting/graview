import { documentOf } from "../../document/remembered.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/**
 * A CODE ACT SAID TO LOSE NOTHING THAT SAYS IT LOSES SOMETHING (HQ
 * feature:f-act-would-change-nothing): `losesNothing: true` beside
 * `destructive` or a relation it `severs`. A host offers an act that loses
 * nothing in one tap, without asking. A document's acts are judged on
 * their effects, by the document's own check (`act-findings.ts`).
 */
export function checkLosesNothing<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  if (documentOf(app)) return;
  for (const mutation of app.mutations ?? []) {
    if (mutation.losesNothing !== true) continue;
    const losses = [...(mutation.destructive ? ["is marked destructive"] : []), ...(mutation.severs ?? []).map((relation) => `severs "${relation}"`)];
    if (losses.length === 0) continue;
    add({
      severity: "warning",
      code: "act-loses-nothing",
      where: `defineMutation("${mutation.name}").losesNothing`,
      message: `"${mutation.name}" says it loses nothing, and it ${losses.join(" and ")}: a host offers it in one tap, without asking.`,
      fix: `Take losesNothing off, or say false; an act that loses nothing neither severs nor is destructive.`,
    });
  }
}
