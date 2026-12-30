/**
 * `@graview/core/storage/migrate`: A CHANGE TO THE APP APPLIED TO A PORT IN
 * PAGES — planned, stepped, undone or abandoned — and whether a port written
 * under one declaration opens under another (`comparePortShapes`). Apart
 * from `@graview/core/storage`, which refuses to read or write while a
 * change applies (`PortNotReady`) and to open a port the declaration no
 * longer matches.
 */
export { abandonPortMigration, applyPortMigration, beginPortMigration, MIGRATION_KEY, migrationIdOf, migrationProgressSeenBy, MigrationReplansSpent, MigrationUnderway, migrationUndoIdOf, portMigrationOf, stepPortMigration, lastPortMigration, undoPortMigration } from "./migration.js";
export type { MigrationDirection, MigrationEstimate, MigrationFinished, MigrationJob, MigrationPhase, MigrationPreview, MigrationProgress, MigrationProgressSeen, MigrationStage, PortMigrationApply, PortMigrationAsk, PortMigrationHooks, PortMigrationStepOptions, PortMigrationUndo } from "./migration.js";
export { comparePortShapes, portShapeOf } from "./port-shape.js";
export type { PortShapeChange, PortShapeCompared } from "./port-shape.js";
