import * as z from "../schema/zod.js";
import { conditionProblems } from "../job-findings.js";
import { MOST_NUDGE_SAYS, type NudgeStep } from "../workflow-shape.js";
import type { KindNoun, StepCheck, StepKind, StepShapes, WorkflowFinding } from "./steps.js";
import type { WorkflowWorld } from "./world.js";

/*
 * TELL A PERSON (Graview HQ feature:f-workflow-nudge-step): for each record
 * of a kind a rule picks, the person it names is told the owner's words —
 * "nudge the owner of each task where status == 'open'". It changes no
 * record, so it writes no kind; it reads the kind and the people. `to` is a
 * relation of the kind that goes to the people kind, a field that holds a
 * person's id, or `"id"` where the kind is itself the people. Telling is
 * the host's (`RunWorkflowOptions.tell`, `@graview/tools/workflows`), which
 * the run asks only for a person who may see the record. `says` is plain
 * text the owner wrote, held to `MOST_NUDGE_SAYS` characters and never read
 * as markup; it is not said in the step's line.
 */

const quoted = (names: Iterable<string>): string => [...names].map((name) => `"${name}"`).join(", ") || "none";

/** Why `to` reaches no person of the kind, in a sentence, or undefined when it does. */
function toProblem(step: NudgeStep, world: WorkflowWorld): { message: string; fix: string } | undefined {
  const people = world.people;
  const kind = world.kinds.get(step.nudge)!;
  if (people === undefined) return { message: `tells the person "${step.to}" names, and the app declares no kind that stands for its people`, fix: `Say "people": true on the kind whose records are the app's people, and name a relation to it or a field holding one's id.` };
  const relations = [...kind.edges].filter((edge) => {
    const to = world.relationTo(step.nudge, edge);
    return to !== undefined && to !== "*" && to.includes(people);
  });
  const ids = Object.entries(kind.fields).filter(([, field]) => field.type === "scalar").map(([name]) => name);
  const fix = `Name ${step.nudge === people ? `"id" (each ${world.noun(people)} themself), ` : ""}a relation of "${step.nudge}" to "${people}" (${quoted(relations)}) or a field holding a ${world.noun(people)}'s id (${quoted(ids)}).`;
  if (step.to === "id") return step.nudge === people ? undefined : { message: `tells each "${step.nudge}" record itself, and "${step.nudge}" records are not the app's people (${people})`, fix };
  if (kind.edges.has(step.to)) {
    const to = world.relationTo(step.nudge, step.to);
    if (to !== undefined && to !== "*" && to.includes(people)) return undefined;
    return { message: `tells the person "${step.to}" names, and "${step.to}" goes to ${to === "*" ? "any kind" : quoted(to ?? [])}, not to the app's people (${people})`, fix };
  }
  const field = kind.fields[step.to];
  if (!field) return { message: `tells the person "${step.to}" names, and "${step.nudge}" has no field or relation called that`, fix };
  if (field.type !== "scalar") return { message: `tells the person "${step.to}" names, and "${step.to}" holds no id of a ${world.noun(people)}`, fix };
  return undefined;
}

export const nudgeStep: StepKind<NudgeStep> = {
  key: "nudge",
  title: "Nudge a person",
  shape: (s: StepShapes) =>
    z.strictObject({
      nudge: s.name("kind"),
      where: z.optional(s.expression),
      to: s.str(1, 120),
      // Held loosely here, so the checker says empty and overlong in its own words (`workflow-nudge-says`).
      says: s.str(0, 4000),
      approve: z.optional(s.approve),
    }),
  findings(step, check: StepCheck): WorkflowFinding[] {
    const { world, said, index } = check;
    const at = `steps.${index}`;
    const out: WorkflowFinding[] = [];
    const kind = world.kinds.get(step.nudge);
    if (!kind) {
      out.push({ code: "workflow-kind-unknown", severity: "error", path: `${at}.nudge`, message: `${said} nudges about "${step.nudge}" records, and "${step.nudge}" is not a kind of this app.`, fix: `Name one of its kinds: ${quoted(world.kinds.keys())}.` });
    } else {
      if (step.where !== undefined) {
        for (const problem of conditionProblems(step.where, step.nudge, kind, world)) {
          out.push({ code: "workflow-where-invalid", severity: "error", path: `${at}.where`, message: `${said} cannot pick its records: ${problem}.`, fix: `Write it in the rule language over the fields of "${step.nudge}" (${quoted(Object.keys(kind.fields))}) and its relations.` });
        }
      }
      const problem = toProblem(step, world);
      if (problem) out.push({ code: "workflow-nudge-to", severity: "error", path: `${at}.to`, message: `${said} ${problem.message}.`, fix: problem.fix });
    }
    const words = step.says.trim();
    if (words.length === 0) out.push({ code: "workflow-nudge-says", severity: "error", path: `${at}.says`, message: `${said} says nothing, so nobody would be told anything.`, fix: "Say in a sentence what the person is told: “A task of yours is still open.”" });
    else if ([...words].length > MOST_NUDGE_SAYS) out.push({ code: "workflow-nudge-says", severity: "error", path: `${at}.says`, message: `${said} says ${[...words].length} characters; a nudge says at most ${MOST_NUDGE_SAYS}.`, fix: "Say it shorter: the person opens the record for the rest." });
    return out;
  },
  words(step, noun: KindNoun) {
    const where = step.where ? ` where ${step.where}` : "";
    if (step.to === "id") return `Nudge each ${noun(step.nudge)}${where}`;
    return `Nudge the ${step.to.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} of each ${noun(step.nudge)}${where}`;
  },
  touches(step, world: WorkflowWorld) {
    return { reads: [...new Set([step.nudge, ...(world.people !== undefined ? [world.people] : [])])], writes: [] };
  },
};
