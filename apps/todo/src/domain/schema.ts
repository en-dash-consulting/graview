import { createSchema, defineNode, effectivity, fileField, isoDate, summarize } from "@graview/core";
import { todoInstallation, todoPersona } from "./installation.js";
import { z } from "zod";

/**
 * A todo list, which is the point.
 *
 * Every other app in this repository was built to prove something specific
 * about the framework, and each asks a reader to learn a domain first — a
 * household's temporal effectivity, a tender's coverage matrix, a football
 * club's formation-to-drill chain. This one asks nothing. Everybody already
 * knows what a task is, so everything on the screen is about GRAVIEW rather
 * than about the domain.
 *
 * It is small and it is not a toy: a kind, an edge that means something, rules
 * that name their own repairs, a lens reused from another domain entirely, and
 * an agent seat. That is the whole shape of the framework in about two hundred
 * lines of declaration.
 */

const dayOfWeek = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

/** Somewhere tasks live. A project, a context, a day — the app does not care. */
export const list = defineNode("list", {
  description: "A place tasks live: a project, a context, a someday pile.",
  fields: z.object({
    label: z.string().min(1),
    /** Ordering is data, so moving a list is a mutation rather than a drag handler. */
    order: z.number().int().min(0),
  }),
  plural: "Lists",
  label: (node) => node.label,
  // A tray, open at the front: what a list actually looks like as a thing.
  figure: "list",
  edges: {
    holds: {
      to: ["task"],
      description: "the tasks on this list",
      // How it reads from the task's end. Same edge, and neither sentence
      // works in both places.
      inverse: "the list it is on",
    },
  },
  display: {
    // An ordering key is a fact about the storage, not about the list.
    hide: ["order"],
  },
});

export const task = defineNode("task", {
  description: "One thing to do.",
  fields: z.object({
    label: z.string().min(1),
    done: z.boolean(),
    /** Absent means no date, which is different from a date in the past. */
    due: isoDate.optional(),
    /*
     * WHEN YOU HAVE ACTUALLY BLOCKED TIME FOR IT.
     *
     * A due date says when something is needed; these say when you intend to
     * do it, which is a different fact and the one a week can be drawn from.
     * Absent means unplanned, and an unplanned task simply does not appear on
     * the week — which is the honest answer rather than inventing a slot.
     *
     * Minutes from midnight, and a weekday, because that is what the timeline
     * lens asks for. The lens has never heard of a task; this app answers its
     * roles with its own fields, and that is the whole integration.
     */
    day: dayOfWeek.optional(),
    plannedAt: z.number().int().min(0).max(1439).optional(),
    plannedUntil: z.number().int().min(0).max(1440).optional(),
    notes: z.string().optional(),
    /*
     * WHAT IS ATTACHED TO IT: a photo of the receipt, the quote as a PDF
     * (FR-162). Each is what the host's upload answered — a path on the host,
     * a name, a type and a size — and is put there from the task's page or
     * its card in the scene, through the host's files (FR-163). Under
     * `pnpm dev` that is the dev server's door; a host without one says so.
     */
    attachments: z.array(fileField()).max(10).optional(),
  }),
  plural: "Tasks",
  label: (node) => node.label,
  figure: "task",
  // A lens asks for roles, not for field names. These are this app's words.
  fieldRoles: { start: "plannedAt", end: "plannedUntil", day: "day" },
  edges: {
    "waits-for": {
      to: ["task"],
      description: "what has to happen first",
      inverse: "what is waiting on this",
    },
  },
  /*
   * How a task READS.
   *
   * The framework renders a record from the declaration alone and can only get
   * so far on its own: `540` is a truthful rendering of a number of minutes
   * and a useless one, and `false` is not a word anybody says about a task.
   * These are decisions only this kind can make.
   */
  display: {
    labels: { due: "Due", plannedAt: "Blocked", plannedUntil: "Until", done: "Finished" },
    format: {
      plannedAt: (value) => clock(Number(value)),
      plannedUntil: (value) => clock(Number(value)),
    },
  },
});

/** Minutes from midnight, as a time somebody would say. */
function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * A rule, as a node.
 *
 * The third construct this app shows, and the one people are most surprised
 * by: the rules a domain enforces are DATA. That is what puts them on screen
 * where somebody can argue with one, and what lets `graview check` report a
 * rule whose invariant nobody registered.
 */
export const rule = defineNode("rule", {
  description: "Something every list and task is held to.",
  fields: z.object({
    label: z.string().min(1),
    spec: z.union([
      z.object({ type: z.literal("nothing-done-before-what-it-waits-for") }),
      z.object({ type: z.literal("nothing-overdue") }),
      z.object({ type: z.literal("a-list-is-not-a-heap") }),
    ]),
    ...effectivity,
  }),
  plural: "Rules",
  label: (node) => node.label,
  // A set square, which is what a standard looks like.
  figure: "rule",
});

/**
 * Why something is on the list at all.
 *
 * The smallest possible version of an idea every app here uses: a note that
 * outlives whoever wrote it, attached to the thing it explains. A `waits-for`
 * edge says what blocks a task; a reason says why anyone cares.
 */
export const reason = defineNode("reason", {
  description: "Why something is here, in whoever's words.",
  fields: z.object({ text: z.string().min(1) }),
  /*
   * A NOTE THAT OUTLIVES WHOEVER WROTE IT DOES NOT GET REWRITTEN.
   *
   * `explain` makes one and no act changes it, which `graview check` reads
   * as a field nobody can ever set — a hole — unless the declaration says
   * the emptiness is the point. It is: the edge is append-only for the same
   * reason, and a rationale you can quietly edit afterwards is not a
   * rationale. (The warning only surfaced once this app had a policy: with
   * no policy every derived edit is permitted, so "nobody may run it" was
   * trivially false and the hole stayed hidden.)
   */
  fixed: { text: "the argument as it was made, kept in the words it was made in" },
  plural: "Reasons",
  // Shortened at a word boundary, and the full text is the heading on a page.
  label: (node) => summarize(node.text),
  figure: "note",
  edges: {
    explains: {
      to: ["task", "list"],
      description: "what this is about",
      inverse: "why this is here",
      // A note that outlives whoever wrote it does not get unwritten.
      // Declared, so the missing severer reads as a decision, not a hole.
      appendOnly: true,
    },
  },
});

/*
 * THE DOMAIN, AND WHO IS HERE.
 *
 * The installation's two kinds join the schema as ordinary kinds — there is
 * no second registry for people, and every derived thing (a record page, an
 * edit act, a district, a lens) works on them unasked. Whether they are
 * DRAWN is a matter for the policy: the module they belong to is shown only
 * to a seat that may administer it.
 *
 * They are spread in as they come. `declareInstallation` used to widen its
 * kinds to `AnyNodeDefinition[]`, so spreading them cost every call site in
 * this app its kind names — the reason this line used to cast them to an
 * empty tuple and leave `user` in the graph and not in the type. They carry
 * their own types now, so `TodoSchema` names all six.
 */
export const todoSchema = createSchema([list, task, rule, reason, ...todoInstallation.kinds, todoPersona]);
export type TodoSchema = typeof todoSchema;
