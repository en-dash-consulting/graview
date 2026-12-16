import { defineApp, readerSettings, Store, type StoreOptions } from "@graview/core";
import { launcherInvariants } from "./invariants.js";
import { launcherMutations } from "./mutations.js";
import { launcherSchema, type LauncherSchema } from "./schema.js";
import { surveySnapshot } from "./survey.js";

/**
 * The desk, declared the way it asks every other app to declare itself —
 * which means `graview check` checks it too, and it can fail its own rules.
 */
export const launcherApp = defineApp({
  name: "launcher",
  schema: launcherSchema,
  mutations: launcherMutations,
  invariants: launcherInvariants,
  /** What belongs to the reader: how big the words are, and whether things move. */
  settings: readerSettings(),
  viewItems: [
    /*
     * Apps against the framework's capabilities: an empty row is a
     * capability nothing uses, an empty column an app exercising nothing.
     * A view of its own on the one face, standing between both districts.
     */
    {
      id: "what-each-app-exercises",
      title: "What each app exercises",
      draws: "coverage",
      bindings: { rows: { kind: "capability" }, columns: { kind: "app" }, link: { edge: "uses" } },
    },
  ],
});

export type LauncherStore = Store<LauncherSchema>;

export function createLauncherStore(
  showing?: string,
  options: Partial<StoreOptions<LauncherSchema>> = {},
): LauncherStore {
  return new Store<LauncherSchema>({
    schema: launcherSchema,
    mutations: launcherMutations,
    invariants: launcherInvariants,
    snapshot: surveySnapshot(showing) as never,
    ...options,
  });
}

export default launcherApp;
