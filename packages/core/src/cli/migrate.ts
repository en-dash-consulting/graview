import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { FORMAT, FORMAT_VERSION } from "../document/format.js";
import { TEMPLATE_FORMAT } from "../document/graview-template.js";
import { handChanges, migrateDocument, MIGRATIONS, writtenLater, type HandChange, type Migration } from "../migrate/registry.js";
import { codeOnly, kindsIn } from "../migrate/source.js";
import { FRAMEWORK_VERSION } from "../version.js";
import { installedVersion } from "./doctor.js";

/**
 * `graview migrate` — A PROJECT BROUGHT UP TO THIS RELEASE'S SHAPES
 * (Graview HQ feature:f-graview-migrate).
 *
 * Runs every migration the project is due (`MIGRATIONS`,
 * `@graview/core/migrate`), in the order the releases made them: each
 * declaration document and template is rewritten in place, as the
 * framework writes JSON (two spaces, or the file's own indent, and its final
 * newline), and each source file that says a shape a release changed is
 * named with the exact change to make, line by line. Run it whenever the
 * product moves to a new Graview; a second run changes nothing.
 */
export const MIGRATE_USAGE = `  graview migrate [<dir>] [--document <file>] [--check] [--dry-run] [--list] [--json]
      Brings the product in <dir> (default .) up to this release's shapes: runs
      every migration it is due, in the order the releases made them. Each
      declaration document and template (.json) is rewritten in place, keeping
      its key order and indent; a second run changes nothing. What it cannot
      rewrite safely — a defineApp in TypeScript, a module that mounts the app —
      it names file by file, each change at its line with the text to write.
      Run it after every upgrade of Graview. --check writes nothing and exits 1
      while anything is due (for CI); --dry-run prints each rewrite as a diff and
      writes nothing; --document rewrites that one file; --list says every
      migration this graview knows. Exits 1 while a change by hand is left.
`;

type Json = Record<string, unknown>;

/** Never walked: what is installed or built, and test fixtures, which keep an older shape on purpose. */
const SKIPPED = new Set(["node_modules", "dist", "build", "coverage", "out", "fixtures", "__fixtures__"]);
const NOT_DECLARATIONS = new Set(["package.json", "package-lock.json", "tsconfig.json", "jsconfig.json"]);
const SOURCE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

/** A declaration document or template that a migration rewrites. */
export interface Rewrite {
  /** Relative to the project. */
  readonly file: string;
  readonly before: string;
  readonly after: string;
  /** The migrations that changed it, by id, in order. */
  readonly applied: readonly string[];
}

/** A source file and the changes it needs by hand, by migration. */
export interface ByHand {
  readonly file: string;
  readonly migrations: readonly { readonly migration: Migration; readonly changes: readonly HandChange[] }[];
}

export interface ProjectPlan {
  readonly root: string;
  readonly rewrites: readonly Rewrite[];
  readonly byHand: readonly ByHand[];
  /** A file no migration can move, with why. */
  readonly refused: readonly { readonly file: string; readonly says: string }[];
}

/** Whether a plan has anything left to do. */
export const isDue = (plan: ProjectPlan): boolean => plan.rewrites.length > 0 || plan.byHand.length > 0 || plan.refused.length > 0;

function walk(dir: string, depth: number, found: string[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries.sort()) {
    if (entry.startsWith(".") || SKIPPED.has(entry)) continue;
    const path = join(dir, entry);
    let stat;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      if (depth > 0) walk(path, depth - 1, found);
    } else if (stat.size < 8 * 1024 * 1024 && ((entry.endsWith(".json") && !NOT_DECLARATIONS.has(entry)) || (SOURCE.test(entry) && !/\.d\.[cm]?ts$/.test(entry)))) {
      found.push(path);
    }
  }
}

/** The indent a JSON file is written with: its first indented line's, else two spaces. */
const indentOf = (text: string): string | number => /\n([ \t]+)["{[\]}]/.exec(text)?.[1] ?? 2;

/** JSON as the framework writes it, in the file's own indent, with its final newline when it had one. */
export const writeJson = (value: unknown, like: string): string => `${JSON.stringify(value, null, indentOf(like))}${like.endsWith("\n") || like === "" ? "\n" : ""}`;

/** What one JSON file becomes, or why it cannot; nothing when it is no declaration or is due nothing. */
function planJson(text: string, migrations: readonly Migration[]): { after: string; applied: readonly string[] } | { refused: string } | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return undefined;
  const json = parsed as Json;
  const template = json["format"] === TEMPLATE_FORMAT;
  if (!template && json["format"] !== FORMAT) return undefined;
  const document = template ? json["document"] : json;
  if (writtenLater(document)) {
    return { refused: `it is format version ${String((document as Json)["formatVersion"])}, written by a later Graview than this one (${FRAMEWORK_VERSION}, which writes ${FORMAT_VERSION}): move to that release rather than migrating back` };
  }
  const { document: moved, applied } = migrateDocument(document, migrations);
  if (applied.length === 0) return undefined;
  return { after: writeJson(template ? { ...json, document: moved } : moved, text), applied };
}

/**
 * What a project is due, read from the disk; writes nothing. `documents`
 * names the declarations to read instead of every one under the project
 * (and then no source is read).
 */
export function planProject(dir: string, options: { readonly documents?: readonly string[]; readonly migrations?: readonly Migration[] } = {}): ProjectPlan {
  const root = resolve(dir);
  const migrations = options.migrations ?? MIGRATIONS;
  const files: string[] = [];
  if (options.documents) files.push(...options.documents.map((file) => resolve(root, file)));
  else walk(root, 8, files);
  const rewrites: Rewrite[] = [];
  const refused: { file: string; says: string }[] = [];
  const sources: { file: string; text: string }[] = [];
  for (const path of files) {
    const file = relative(root, path) || path;
    let text: string;
    try {
      text = readFileSync(path, "utf8");
    } catch (error) {
      refused.push({ file, says: (error as { code?: string }).code === "ENOENT" ? "there is no such file" : `it cannot be read: ${error instanceof Error ? error.message : String(error)}` });
      continue;
    }
    if (path.endsWith(".json")) {
      const plan = planJson(text, migrations);
      if (plan && "refused" in plan) refused.push({ file, says: plan.refused });
      else if (plan) rewrites.push({ file, before: text, after: plan.after, applied: plan.applied });
      else if (options.documents) {
        try {
          JSON.parse(text);
        } catch {
          refused.push({ file, says: "it is not JSON" });
        }
      }
    } else sources.push({ file, text });
  }
  // Every kind declared in code, wherever it is, with its plural: a kind's list is reached by it.
  const kinds = sources.flatMap(({ text }) => (text.includes("defineNode") ? kindsIn(text, codeOnly(text)) : []));
  const byHand = sources.flatMap(({ file, text }) => {
    const found = handChanges({ file, text, kinds }, migrations);
    return found.length > 0 ? [{ file, migrations: found }] : [];
  });
  return { root, rewrites, byHand, refused };
}

/** The changes a plan makes, written to the disk. */
export function applyPlan(plan: ProjectPlan): void {
  for (const one of plan.rewrites) writeFileSync(resolve(plan.root, one.file), one.after, "utf8");
}

/**
 * A line diff, as `diff -u` prints one, with two lines of context: what a
 * dry run shows of each rewrite.
 */
export function lineDiff(before: string, after: string, context = 2): string {
  const a = before.split("\n");
  const b = after.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const left = a.slice(head, a.length - tail);
  const right = b.slice(head, b.length - tail);
  // The longest common subsequence of what differs, when it is small enough to work out; else one block out and one in.
  const ops: { kind: " " | "-" | "+"; line: string }[] = [];
  if (left.length * right.length <= 4_000_000) {
    const table = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1));
    for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) table[i]![j] = left[i] === right[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    let i = 0;
    let j = 0;
    while (i < left.length || j < right.length) {
      if (i < left.length && j < right.length && left[i] === right[j]) {
        ops.push({ kind: " ", line: left[i]! });
        i += 1;
        j += 1;
      } else if (i < left.length && (j === right.length || table[i + 1]![j]! >= table[i]![j + 1]!)) {
        ops.push({ kind: "-", line: left[i]! });
        i += 1;
      } else {
        ops.push({ kind: "+", line: right[j]! });
        j += 1;
      }
    }
  } else {
    ops.push(...left.map((line) => ({ kind: "-" as const, line })), ...right.map((line) => ({ kind: "+" as const, line })));
  }
  const all = [...a.slice(0, head).map((line) => ({ kind: " " as const, line })), ...ops, ...a.slice(a.length - tail).map((line) => ({ kind: " " as const, line }))];
  // Each line's number in the file before and after.
  const at: { old: number; now: number }[] = [];
  let old = 1;
  let now = 1;
  for (const op of all) {
    at.push({ old, now });
    if (op.kind !== "+") old += 1;
    if (op.kind !== "-") now += 1;
  }
  // Hunks: every change with `context` lines around it, runs that touch merged.
  const ranges: [number, number][] = [];
  all.forEach((op, index) => {
    if (op.kind === " ") return;
    const from = Math.max(0, index - context);
    const to = Math.min(all.length - 1, index + context);
    const last = ranges[ranges.length - 1];
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else ranges.push([from, to]);
  });
  const out: string[] = [];
  for (const [from, to] of ranges) {
    const hunk = all.slice(from, to + 1);
    const olds = hunk.filter((op) => op.kind !== "+").length;
    const news = hunk.filter((op) => op.kind !== "-").length;
    out.push(`@@ -${at[from]!.old},${olds} +${at[from]!.now},${news} @@`, ...hunk.map((op) => `${op.kind}${op.line}`));
  }
  return out.join("\n");
}

const named = (migration: Migration): string => `${migration.id} (${migration.since})`;
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const indented = (text: string, by: string): string => text.split("\n").map((line) => `${by}${line}`).join("\n");

/** A plan said in words: what was (or would be) rewritten, what is left by hand, and what cannot move. */
export function sayPlan(plan: ProjectPlan, how: { readonly mode: "write" | "check" | "dry-run"; readonly migrations?: readonly Migration[]; readonly cwd?: string }): string {
  const where = relative(how.cwd ?? process.cwd(), plan.root) || ".";
  if (!isDue(plan)) return `✓ nothing is due: every declaration in ${where} is in this graview's shapes (${FRAMEWORK_VERSION}, document format ${FORMAT_VERSION}).\n`;
  const migrations = how.migrations ?? MIGRATIONS;
  const byId = new Map(migrations.map((one) => [one.id, one]));
  const lines: string[] = [];
  const files = plan.rewrites.length + plan.byHand.length + plan.refused.length;
  lines.push(`graview migrate: ${plural(files, "file")} in ${where} ${how.mode === "write" ? (plan.rewrites.length > 0 ? "were" : "are") : "are"} due ${how.mode === "write" ? "a migration" : "migrations"} for ${FRAMEWORK_VERSION}.`, "");
  for (const one of plan.rewrites) {
    const ran = one.applied.map((id) => named(byId.get(id) ?? { id, since: "?", says: "" }));
    if (how.mode === "write") lines.push(`  ✓ ${one.file}: rewritten — ${ran.join(", ")}`);
    else lines.push(`  ✗ ${one.file}: due ${ran.join(", ")}; graview migrate rewrites it`);
    if (how.mode === "dry-run") lines.push(indented(lineDiff(one.before, one.after), "      "));
  }
  for (const one of plan.byHand) {
    const count = one.migrations.reduce((sum, { changes }) => sum + changes.length, 0);
    lines.push(`  ✗ ${one.file}: ${plural(count, "change")} to make by hand`);
    for (const { migration, changes } of one.migrations) {
      lines.push(`      ${named(migration)}: ${migration.says}`);
      for (const change of changes) {
        lines.push(`        line ${change.line}${change.through ? `–${change.through}` : ""}: ${change.says}`);
        if (change.write !== undefined) lines.push(`          write:`, indented(change.write.replace(/^\s*\n/, ""), "            "));
      }
    }
  }
  for (const one of plan.refused) lines.push(`  ✗ ${one.file}: not migrated — ${one.says}`);
  lines.push("");
  if (how.mode === "write") lines.push(plan.byHand.length > 0 ? "Make the changes above by hand, then run graview migrate --check: it exits 0 once nothing is due." : "Run graview check to see the rewritten declarations compile.");
  else lines.push(how.mode === "dry-run" ? "Nothing was written. graview migrate makes the rewrites." : "Nothing was written. Run graview migrate to make the rewrites; it names each change to make by hand.");
  return `${lines.join("\n")}\n`;
}

/**
 * What `graview check` says of a project that is due a migration: one
 * warning a file, with the command that does it. Reads the disk.
 */
export function migrationFindings(root: string, migrations: readonly Migration[] = MIGRATIONS): { readonly severity: "warning"; readonly code: string; readonly where: string; readonly message: string; readonly fix: string }[] {
  const plan = planProject(root, { migrations });
  const byId = new Map(migrations.map((one) => [one.id, one]));
  return [
    ...plan.rewrites.map((one) => ({
      severity: "warning" as const,
      code: "migration-due",
      where: one.file,
      message: `${one.file} is due ${one.applied.map((id) => named(byId.get(id)!)).join(", ")}: it is read in this release's shapes, and the file still says the older ones.`,
      fix: `run graview migrate ${relative(process.cwd(), plan.root) || "."}, which rewrites it in place (--dry-run shows the diff first)`,
    })),
    ...plan.byHand.map((one) => ({
      severity: "warning" as const,
      code: "migration-due",
      where: `${one.file}:${one.migrations[0]!.changes[0]!.line}`,
      message: `${one.file} says ${one.migrations.length === 1 ? "a shape" : "shapes"} ${one.migrations.map(({ migration }) => named(migration)).join(" and ")} changed, in ${plural(one.migrations.reduce((sum, { changes }) => sum + changes.length, 0), "place")}.`,
      fix: `run graview migrate ${relative(process.cwd(), plan.root) || "."}: it names each change to make by hand, with the text to write`,
    })),
  ];
}

/** Every migration this graview knows, in order. */
export const sayMigrations = (migrations: readonly Migration[] = MIGRATIONS): string =>
  `${migrations.map((one) => `  ${named(one)}${one.document ? " [declarations]" : ""}${one.source ? " [code, by hand]" : ""}\n      ${one.says}`).join("\n")}\n`;

export function migrateCommand(argv: readonly string[], options: { readonly migrations?: readonly Migration[]; readonly cwd?: string } = {}): number {
  const migrations = options.migrations ?? MIGRATIONS;
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(MIGRATE_USAGE);
    return 0;
  }
  if (argv.includes("--list")) {
    process.stdout.write(sayMigrations(migrations));
    return 0;
  }
  const documentAt = argv.indexOf("--document");
  const document = documentAt === -1 ? undefined : argv[documentAt + 1];
  if (documentAt !== -1 && (!document || document.startsWith("--"))) {
    process.stderr.write(`graview migrate: --document names a declaration to migrate, like --document app.json\n`);
    return 2;
  }
  const unknown = argv.filter((arg, index) => arg.startsWith("--") && !["--document", "--check", "--dry-run", "--json"].includes(arg) && argv[index - 1] !== "--document");
  if (unknown.length > 0) {
    process.stderr.write(`graview migrate: ${unknown.join(", ")} is not a flag it takes\n\n${MIGRATE_USAGE}`);
    return 2;
  }
  const check = argv.includes("--check");
  const dryRun = argv.includes("--dry-run");
  const cwd = options.cwd ?? process.cwd();
  const dir = argv.find((arg, index) => !arg.startsWith("--") && argv[index - 1] !== "--document") ?? ".";
  const root = resolve(cwd, dir);
  /*
   * The product's own release migrates it. A graview newer than the core the
   * product installed would write a declaration that core cannot read, and
   * an older one knows none of the newer migrations.
   */
  const installed = installedVersion(root, "@graview/core");
  if (installed && installed.version !== FRAMEWORK_VERSION) {
    process.stderr.write(
      `graview migrate: this graview is ${FRAMEWORK_VERSION}, and ${relative(cwd, root) || "."} has @graview/core ${installed.version} installed. Move every @graview/* package and graview to the release you are upgrading to, install, and run the product's own: pnpm exec graview migrate (npx --no-install graview migrate).\n`,
    );
    return 2;
  }
  const plan = planProject(root, { migrations, ...(document ? { documents: [resolve(cwd, document)] } : {}) });
  const mode = check ? "check" : dryRun ? "dry-run" : "write";
  if (mode === "write") applyPlan(plan);
  if (argv.includes("--json")) {
    process.stdout.write(
      `${JSON.stringify(
        {
          due: isDue(plan),
          written: mode === "write",
          rewrites: plan.rewrites.map(({ file, applied }) => ({ file, applied })),
          byHand: plan.byHand.map(({ file, migrations: found }) => ({ file, migrations: found.map(({ migration, changes }) => ({ id: migration.id, since: migration.since, says: migration.says, changes })) })),
          refused: plan.refused,
        },
        null,
        2,
      )}\n`,
    );
  } else process.stdout.write(sayPlan(plan, { mode, migrations, cwd }));
  if (plan.refused.length > 0) return 1;
  if (mode === "check") return isDue(plan) ? 1 : 0;
  if (mode === "dry-run") return 0;
  return plan.byHand.length > 0 ? 1 : 0;
}
