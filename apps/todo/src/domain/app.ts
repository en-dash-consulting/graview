import { defineApp, readerSettings, Store, type StoreOptions } from "@graview/core";
import { thingsBrand } from "./brand.js";
import { todoInstallation } from "./installation.js";
import { todoInvariants } from "./invariants.js";
import { todoMutations } from "./mutations.js";
import { todoPolicy } from "./policy.js";
import { todoSchema, type TodoSchema } from "./schema.js";

/** The domain's acts and the installation's, which are acts like any other. */
export const todoActs = [...todoMutations, ...todoInstallation.mutations] as typeof todoMutations;

/**
 * The whole app, in one object.
 *
 * `graview check` reads exactly this, and so does the docs generator. An app
 * whose entire surface is declared is an app a build can verify and an agent
 * can read — which is the claim the framework rests on, and the reason this
 * file has no logic in it.
 */
export const todoApp = defineApp({
  name: "todo",
  schema: todoSchema,
  mutations: todoActs,
  invariants: todoInvariants,
  /*
   * WHO MAY DO WHAT, declared once and enforced by the store.
   *
   * Not a UI concern with a UI copy of the rules: the strip, the pages, the
   * agent's tool list and the seat all narrow from this, and an act nobody
   * may run is stated with the policy's own sentence rather than hidden.
   */
  policy: todoPolicy,
  /*
   * The installation's kinds are a MODULE drawn only for those who keep it.
   * A member never meets a district of people, a record page for one, or an
   * act on one — not refused, absent.
   */
  modules: todoInstallation.modules,
  /*
   * What belongs to the READER rather than to the installation: how big the
   * words are, and whether things move. The profile pane draws exactly
   * these, and the shell has already carried the answer to the root
   * element — no component here hears about either.
   */
  settings: readerSettings(),
  brand: thingsBrand,
  /*
   * WHO IT IS FOR AND WHAT THEY COME TO DO (Roadmap f-app-jobs). Not a
   * picture and not a page: the questions a household brings to its list,
   * in its own words, each answered by the tasks a rule holds for, in an
   * order, with the act they take next. `graview check` holds each to the
   * declaration; the describer, a seat's model and a design read them.
   */
  purpose: {
    for: "A household keeping one list of chores and errands together, mostly on phones",
    jobs: [
      { name: "late", ask: "What's late?", kind: "task", where: "not done and due < today()", sort: "due", act: "finish" },
      { name: "unplanned", ask: "What still needs a slot this week?", kind: "task", where: "not done and day == null", sort: "due", act: "plan-it" },
    ],
  },
  /*
   * WHAT STANDS ON THE BAR (FR-145, ranked): the tasks, the lists and the
   * two pictures of the work. The rules, the reasons, the people and who
   * may do what are one press further, in "More" — there, not hidden.
   */
  pages: {
    primary: ["task", "list", "the-week", "the-month"],
  },
  /*
   * WHERE THE HOUSEHOLD TALKS (Graview HQ feature:f-chat-rooms). One room
   * for the whole list, and a thread on every task — "who has the van
   * keys?" said where the van is booked. Declared, not built: the
   * framework adds the message kind and the acts that post, edit and
   * remove, a room's page and a task's thread under its page, and counts
   * what is new on the bell. `@Nora` tells Nora.
   */
  rooms: {
    household: { title: "Household", description: "Anything about the house that is not one task." },
    "task-talk": { title: "Comments", about: "task", moderate: ["keeper"] },
  },
  /*
   * THE APP'S VIEWS, ONE LIST (format 2). A kind's list says how it opens;
   * each picture is a place — a pill on the bar, a drive-in from altitude,
   * a page at /places/<id> — and the framework draws it from these lines
   * alone: the UI registers none of them. The week is declared last, so it
   * is what the tasks' district draws when an address names no picture.
   */
  viewItems: [
    /*
     * A LIST NOBODY EXPORTS (Roadmap f-view-export-csv). Every list offers
     * "Export CSV" of what it shows; the reasons are the household's own
     * words about why a task matters, so this one offers it to nobody.
     * Grouped by whether they are finished, the finished tasks stand last
     * and shut — and an export still writes them.
     */
    { id: "tasks", of: "task", draws: "list", options: { group: { by: "done", closed: ["true"] } } },
    { id: "reasons", of: "reason", draws: "list", export: false },
    {
      /*
       * WHO MAY DO WHAT, as a picture of the people. The reach lens reads
       * the policy the store refuses with — the same function, not a second
       * copy — and draws what each role reaches. A member never sees it,
       * because a member never sees the people.
       */
      id: "who-may-do-what",
      title: "Who may do what",
      of: "user",
      draws: "reach",
    },
    {
      /*
       * The calendar, over the same tasks, answering the other question.
       *
       * The week is minutes of a day in named columns and cannot say "due
       * on the 14th of next month". It names no day: it opens on the
       * store's own (`?today=` for a harness, the real one otherwise), the
       * same day the home's "late" and the quick ask's "this week" mean.
       */
      id: "the-month",
      title: "The month",
      draws: "calendar",
      bindings: { task: { start: "due", done: "done" } },
      options: { range: "month" },
    },
    {
      /*
       * The timeline, written for a household's week, reused here unchanged.
       *
       * This app says only which of ITS fields are `start` and `end` — the
       * lens has never heard of a task. That reuse is the framework's central
       * claim, and it is worth seeing in the smallest app rather than only in
       * the ones built to prove it. Its columns are the values `day` takes.
       */
      id: "the-week",
      title: "The week",
      draws: "timeline",
      bindings: { task: { start: "plannedAt", end: "plannedUntil", column: "day" } },
    },
  ],
});

export type TodoStore = Store<TodoSchema>;

export function createTodoStore(options: Partial<StoreOptions<TodoSchema>> = {}): TodoStore {
  return new Store<TodoSchema>({
    // The app's own schema, acts and policy: its rooms' message kind and acts folded in (`defineApp`).
    schema: todoApp.schema as TodoSchema,
    mutations: todoApp.mutations as typeof todoActs,
    invariants: todoInvariants,
    policy: todoApp.policy ?? todoPolicy,
    modules: todoInstallation.modules,
    ...options,
  });
}

export default todoApp;
