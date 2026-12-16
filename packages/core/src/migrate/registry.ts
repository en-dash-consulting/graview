import { respellDocument, RESPELLED } from "../document/respell.js";
import { FORMAT, FORMAT_VERSION } from "../document/format.js";
import { UPGRADES } from "../document/upgrade.js";
import { format2InCode } from "./format-2-in-code.js";
import { oneMenuInCode } from "./one-menu-in-code.js";

/*
 * WHAT A PROJECT IS DUE WHEN GRAVIEW MOVES ON (Graview HQ feature:f-graview-migrate).
 *
 * A breaking release changes a shape a product wrote down: a key of its
 * declaration, a prop it hands the Shell. The framework already reads an
 * older declaration document — `upgradeDocument` moves a format-1 document
 * to format 2 in memory as it compiles, and a key renamed within a format is
 * read as its current name (respell.ts) — but nothing wrote the file on disk
 * again, and a `defineApp` in TypeScript was changed by hand from a
 * changeset's Compatibility line. `graview migrate` is that, run whenever
 * a product upgrades: each entry here is one change a release made, in
 * the order they were made, and the command runs every one a project is due.
 *
 * An entry says what it moves in a declaration document (pure, and nothing
 * when the document is not due it), and what a source file says that it
 * changes, each at its line with the exact text to write instead — source
 * is never rewritten, because its comments, imports and expressions are the
 * author's. A breaking release adds its entry at the end.
 *
 * This is the declaration, not the records: a change to an app that keeps
 * its stored graph (a renamed field's values, a dropped kind's records) is
 * `planMigration` (document/migrate.ts), which a host runs against what it
 * stores, and `@graview/ship`'s migrations, which run against an op log.
 */

type Json = Record<string, unknown>;

/** One change a source file needs, made by hand. */
export interface HandChange {
  /** The line it starts on, from 1. */
  readonly line: number;
  /** The line it ends on, when it spans several. */
  readonly through?: number;
  /** What to do, as a sentence. */
  readonly says: string;
  /** The text to write, when there is exactly one: in place of those lines, or where `says` puts it. */
  readonly write?: string;
}

/** A source file as a migration reads it. */
export interface SourceFile {
  /** Its path, relative to the project. */
  readonly file: string;
  readonly text: string;
  /** Each kind the project declares in code (`defineNode("task", { plural: "Tasks" })`), in order, with its plural where it says one. */
  readonly kinds: readonly { readonly kind: string; readonly plural?: string }[];
}

export interface Migration {
  /** Its name, as the command says it: `format-2`. */
  readonly id: string;
  /** The release that made the change. */
  readonly since: string;
  /** What it changes, as a sentence. */
  readonly says: string;
  /** For a step of the document format, the version it moves from (UPGRADES' key). */
  readonly formatFrom?: number;
  /** The document moved, or undefined when it is not due this one. Pure: the document handed is never changed. Idempotent: what it returns is not due it again. */
  readonly document?: (document: Json) => Json | undefined;
  /** The changes a source file needs by hand; none when it says nothing this migration changed. */
  readonly source?: (file: SourceFile) => readonly HandChange[];
}

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isDocument = (document: Json): boolean => document["format"] === FORMAT;

/** A step of the document format, from UPGRADES: due a document of the format it moves from. */
function formatStep(from: number, since: string, says: string, source?: Migration["source"]): Migration {
  return {
    id: `format-${from + 1}`,
    since,
    says,
    formatFrom: from,
    document: (document) => {
      if (!isDocument(document) || document["formatVersion"] !== from) return undefined;
      const step = UPGRADES[from];
      if (!step) throw new Error(`there is no upgrade from format ${from} to ${from + 1}`);
      return { ...step(structuredClone(document)), formatVersion: from + 1 };
    },
    ...(source ? { source } : {}),
  };
}

/** The keys renamed within a format (FR-134): due a document that still says one of them. */
const RESPELLINGS: Migration = {
  id: "respelled-keys",
  since: RESPELLED[0]!.since,
  says: `A key renamed within a format is written by its current name (${RESPELLED.map((one) => `${one.was} → ${one.now}`).join(", ")}).`,
  document: (document) => {
    if (!isDocument(document)) return undefined;
    const { document: respelled, respelled: which } = respellDocument(document);
    return which.length > 0 ? structuredClone(respelled) : undefined;
  },
};

/**
 * EVERY MIGRATION, IN THE ORDER THE RELEASES MADE THEM. A breaking release
 * adds its entry at the end; a step of the document format is one entry
 * (a test fails while a step of UPGRADES has none).
 */
export const MIGRATIONS: readonly Migration[] = [
  RESPELLINGS,
  formatStep(1, "0.3.0", "A kind's lists and the titled lenses are one list of views: views.items in a document, viewItems in code (document format 2).", format2InCode),
  {
    id: "one-menu",
    since: "0.3.0",
    says: "A host's appMenu and hostActions are one menu, { app, workspace, global }, each section's rows a list.",
    source: oneMenuInCode,
  },
];

export interface Migrated {
  /** The document with every migration it was due run on it, in order; the one handed when it was due none. */
  readonly document: unknown;
  /** The migrations that changed it, by id, in the order they ran. */
  readonly applied: readonly string[];
}

/** A declaration document moved by every migration it is due, in order. Pure and idempotent: a migrated document is due nothing. */
export function migrateDocument(document: unknown, migrations: readonly Migration[] = MIGRATIONS): Migrated {
  if (!isObject(document)) return { document, applied: [] };
  let current: Json = document;
  const applied: string[] = [];
  for (const migration of migrations) {
    const moved = migration.document?.(current);
    if (moved === undefined) continue;
    current = moved;
    applied.push(migration.id);
  }
  return { document: current, applied };
}

/** Whether a document says a format later than this build reads, which no migration moves back. */
export const writtenLater = (document: unknown): boolean => isObject(document) && isDocument(document) && typeof document["formatVersion"] === "number" && document["formatVersion"] > FORMAT_VERSION;

/** What a source file needs by hand, by migration, in the order the migrations were made. */
export function handChanges(file: SourceFile, migrations: readonly Migration[] = MIGRATIONS): { readonly migration: Migration; readonly changes: readonly HandChange[] }[] {
  return migrations.flatMap((migration) => {
    const changes = migration.source?.(file) ?? [];
    return changes.length > 0 ? [{ migration, changes }] : [];
  });
}
