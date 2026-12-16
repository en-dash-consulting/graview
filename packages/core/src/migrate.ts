/*
 * `@graview/core/migrate` — what a project is due when Graview moves on
 * (Graview HQ feature:f-graview-migrate): the migrations each breaking
 * release adds, a declaration document moved by every one it is due, and
 * what a source file says that a release changed, with the text to write.
 * `graview migrate` runs it over a project; `graview doctor` and `graview
 * check` say when it is due.
 *
 * An entry of its own, beside the checker and off `@graview/core`: no page
 * migrates, and a hosted page imports the main entry up front.
 */
export { handChanges, migrateDocument, MIGRATIONS, writtenLater } from "./migrate/registry.js";
export type { HandChange, Migrated, Migration, SourceFile } from "./migrate/registry.js";
