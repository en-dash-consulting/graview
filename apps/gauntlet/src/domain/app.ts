import { defineApp, readerSettings, Store, type StoreOptions } from "@graview/core";
import { gauntletBrand } from "./brand.js";
import { invariants } from "./invariants.js";
import { mutations } from "./mutations.js";
import { policy } from "./policy.js";
import { gauntletSchema, type GauntletSchema } from "./schema.js";

/**
 * The whole surface, in one object, and no React in this directory: `graview
 * check` reads it in Node, and so does the test that holds every awkward
 * shape in place (`tests/the-awkward-shapes.test.ts`).
 */
export const gauntletApp = defineApp({
  name: "Program",
  schema: gauntletSchema,
  mutations,
  invariants,
  policy,
  brand: gauntletBrand,
  settings: readerSettings(),
  /*
   * WHERE THE PROGRAM'S PEOPLE TALK (Graview HQ feature:f-chat-rooms): a
   * room only the program's own people read, and a thread on each member
   * of staff, which follows the staff's own sight — a visitor, who sees no
   * staff, sees none of what is said about them.
   */
  rooms: {
    "program-team": { title: "Program team", read: ["chair", "reviewer", "volunteer", "scheduler"], moderate: ["chair"] },
    "staff-notes": { title: "Notes on this person", about: "staff", moderate: ["chair"] },
  },
  /*
   * TWO PICTURES, DECLARED AND DRAWN (FR-79): each titled, so each is a
   * place the framework draws from these lines; the UI registers neither.
   * The timetable is declared last, so it is what the talks' district draws
   * when an address names no picture.
   */
  viewItems: [
    /* What the talks are about, at real size: thousands of rows, forty-eight columns (W-122). */
    {
      id: "what-the-talks-are-about",
      title: "What the talks are about",
      draws: "coverage",
      bindings: { rows: { kind: "talk" }, columns: { kind: "topic" }, link: { edge: "about" } },
    },
    /*
     * A CALENDAR OVER TWO KINDS: talks and workshops, each by its own start
     * (W-144). It opens on the week of the latest edition — two hundred
     * talks in three days — and looks out over the ten years.
     */
    {
      id: "the-timetable",
      title: "The timetable",
      draws: "calendar",
      bindings: { talk: { start: "startsAt" }, workshop: { start: "startsAt" } },
      options: { today: "2026-09-28", range: "week", horizon: { years: 10, title: "Ten editions" } },
    },
    /*
     * A LIST CUT SHORT, drawn from blocks: twelve workshops of a hundred, and
     * "See all" under them on the routed face — a state no
     * harness reached until the ninth walk, whose count was said bare (W-198). On the workshops, not the talks: a lens
     * is the stop a kind's district goes in to, and the talks' is where the
     * journeys narrow by a number.
     */
    { id: "a-dozen-workshops", title: "A dozen workshops", of: "workshop", draws: "blocks", options: { blocks: [{ list: "all('workshop')", as: "row", limit: 12 }] } },
  ],
});

export type GauntletStore = Store<GauntletSchema>;

export function createStore(options: Partial<StoreOptions<GauntletSchema>> = {}): GauntletStore {
  // The app's own schema, acts and policy: its rooms' message kind, acts and sights folded in (`defineApp`).
  return new Store<GauntletSchema>({ schema: gauntletApp.schema as GauntletSchema, mutations: gauntletApp.mutations as typeof mutations, invariants, policy: gauntletApp.policy ?? policy, ...options });
}

export default gauntletApp;
