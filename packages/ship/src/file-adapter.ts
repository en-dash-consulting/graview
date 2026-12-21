import { closeSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { assertHead, bareOp, TouchedRows, type Epoch, type LogArchive, type Operation, type PersistenceAdapter, type TouchedChange } from "@graview/core";
import type { GraphSnapshot } from "./snapshot.js";
import type { StoredMeta } from "./meta.js";

/**
 * Persistence a self-hoster can READ: a directory per scope holding
 * `snapshot.json` (the current graph), `log.jsonl` (one operation per line,
 * append-only — history as plain lines a person can grep), `meta.json`
 * (the stored schema version the migration engine compares against),
 * `epochs.json` (the base graphs the log folds from, FR-27), and, once the
 * log has been compacted behind an undo horizon (FR-23), `archive/` with
 * the ops and epochs from before it, as `log.jsonl` and `epochs.json` again.
 * A change since the snapshot was last written whole is a line of
 * `touched.jsonl` (the records and links it wrote and took out), folded
 * onto `snapshot.json` as it is read, and into it once the lines outgrow it.
 *
 * Deliberately boring. The core's sqlite adapter exists for scale; this one
 * exists so "where is my data" has an answer anyone can open.
 */
export interface FileAdapter extends PersistenceAdapter<string> {
  loadMeta(scope: string): StoredMeta | null;
  saveMeta(scope: string, meta: StoredMeta): void;
  /**
   * The directory it writes into.
   *
   * Said out loud because "where is my data" is the question this adapter
   * exists to answer, and a health report that could only repeat the scope
   * name was answering a different one.
   */
  readonly root: string;
}

/** The last non-empty line of a file, read from its end a piece at a time: an op log can be long. */
function lastLine(path: string): string | undefined {
  if (!existsSync(path)) return undefined;
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const PIECE = 64 * 1024;
    let end = size;
    let tail = Buffer.alloc(0);
    while (end > 0) {
      const start = Math.max(0, end - PIECE);
      const piece = Buffer.alloc(end - start);
      readSync(fd, piece, 0, piece.length, start);
      tail = Buffer.concat([piece, tail]);
      end = start;
      const text = tail.toString("utf8").replace(/\s+$/, "");
      const at = text.lastIndexOf("\n");
      if (at >= 0) return text.slice(at + 1);
      if (end === 0) return text.length > 0 ? text : undefined;
    }
    return undefined;
  } finally {
    closeSync(fd);
  }
}

/**
 * THE ONE FOLDER A SCOPE NAMES, directly beneath the root. A scope is an
 * app's name more often than not, and a declaration document names itself:
 * one holding a slash, a backslash, a NUL, or that is "." or "..", would
 * reach a folder outside the data directory — loaded, written over, and on
 * a fresh start removed — so it is refused before any file is touched.
 */
export function scopeDirectory(root: string, scope: string): string {
  if (scope === "" || scope === "." || scope === ".." || /[\\/\0]/.test(scope)) {
    throw new Error(`graview ship: ${JSON.stringify(scope)} cannot name a store's folder: a scope is one name, with no slash, and is not "." or "..".`);
  }
  const base = resolve(root);
  const directory = resolve(base, scope);
  if (dirname(directory) !== base) throw new Error(`graview ship: ${JSON.stringify(scope)} would name a folder outside ${base}.`);
  return directory;
}

export function createFileAdapter(root: string): FileAdapter {
  const place = (scope: string, file: string) => join(scopeDirectory(root, scope), file);
  const read = <T>(path: string): T | null => {
    if (!existsSync(path)) return null;
    return JSON.parse(readFileSync(path, "utf8")) as T;
  };
  const write = (path: string, value: unknown) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  };
  /** Written whole and moved into place, so a crash leaves the old file or the new one. */
  const replace = (path: string, text: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.tmp`, text);
    renameSync(`${path}.tmp`, path);
  };
  const lines = (path: string): Operation[] =>
    existsSync(path)
      ? readFileSync(path, "utf8")
          .split("\n")
          .filter((line) => line.trim().length > 0)
          .map((line) => JSON.parse(line) as Operation)
      : [];
  // Rewritten in op format 2: a line format 1 wrote goes without the inverse its primitives say (`bareOp`).
  const jsonl = (ops: readonly Operation[]) => ops.map((op) => `${JSON.stringify(bareOp(op))}\n`).join("");
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  /** The changes since the snapshot was written whole, one a line (`saveTouched`). */
  const TOUCHED = "touched.jsonl";
  /** The lines being folded into a snapshot, while it is written. */
  const FOLDING = "touched.folding.jsonl";
  const touchedLines = (scope: string): TouchedChange[] => {
    const path = place(scope, TOUCHED);
    return existsSync(path)
      ? readFileSync(path, "utf8")
          .split("\n")
          .filter((line) => line.trim().length > 0)
          .map((line) => JSON.parse(line) as TouchedChange)
      : [];
  };
  /*
   * THE WHOLE GRAPH WRITTEN, AND THE LINES IT HOLDS LET GO, so that a crash
   * at any step leaves the graph that was saved before or the one being
   * saved, never the lines folded twice: the snapshot is written beside
   * the old one, the lines moved aside, the snapshot moved into place,
   * the lines removed. `settle` finishes or forgets what a crash left.
   */
  const writeWhole = (scope: string, snapshot: GraphSnapshot): void => {
    const path = place(scope, "snapshot.json");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.tmp`, `${JSON.stringify(snapshot, null, 2)}\n`);
    if (existsSync(place(scope, TOUCHED))) renameSync(place(scope, TOUCHED), place(scope, FOLDING));
    renameSync(`${path}.tmp`, path);
    rmSync(place(scope, FOLDING), { force: true });
  };
  const settle = (scope: string): void => {
    const path = place(scope, "snapshot.json");
    if (existsSync(place(scope, FOLDING))) {
      // The lines were moved aside: the snapshot beside the old one holds them, and goes into place if it has not yet.
      if (existsSync(`${path}.tmp`)) renameSync(`${path}.tmp`, path);
      rmSync(place(scope, FOLDING), { force: true });
    } else rmSync(`${path}.tmp`, { force: true });
  };
  /** The seq the log begins at: its checkpoint's, once compacted (FR-23). */
  const horizonOf = (scope: string): number =>
    [...(read<Epoch[]>(place(scope, "epochs.json")) ?? [])].reverse().find((epoch) => epoch.horizon)?.seq ?? 0;
  const archiveOf = (scope: string): LogArchive => ({
    ops: lines(place(scope, join("archive", "log.jsonl"))),
    epochs: read<Epoch[]>(place(scope, join("archive", "epochs.json"))) ?? [],
  });

  return {
    name: "file",
    root,
    async load(scope) {
      settle(scope);
      const stored = read<GraphSnapshot>(place(scope, "snapshot.json"));
      const changes = touchedLines(scope);
      if (changes.length === 0) return stored;
      const rows = new TouchedRows(stored);
      for (const change of changes) rows.fold(change);
      return rows.saved() as GraphSnapshot;
    },
    async save(scope, snapshot) {
      settle(scope);
      writeWhole(scope, snapshot);
    },
    /*
     * WHAT ONE CHANGE TOUCHED, A LINE (Graview HQ
     * feature:f-live-write-costs-what-it-touches): appended to
     * `touched.jsonl` rather than the whole graph written again, and folded
     * into `snapshot.json` once the lines take more than it does, so a
     * write costs what it touched and the file stays one a person can open.
     */
    async saveTouched(scope, change) {
      settle(scope);
      const path = place(scope, TOUCHED);
      mkdirSync(dirname(path), { recursive: true });
      appendFileSync(path, `${JSON.stringify(change)}\n`);
      const snapshot = place(scope, "snapshot.json");
      if (statSync(path).size > (existsSync(snapshot) ? statSync(snapshot).size : 0)) {
        const rows = new TouchedRows(read<GraphSnapshot>(snapshot));
        for (const one of touchedLines(scope)) rows.fold(one);
        writeWhole(scope, rows.saved() as GraphSnapshot);
      }
    },
    async delete(scope) {
      rmSync(scopeDirectory(root, scope), { recursive: true, force: true });
    },
    async loadLog(scope) {
      /*
       * From the horizon on. A compaction writes the archive, then the
       * checkpoint, then the tail: a crash before the tail is rewritten
       * leaves ops behind the checkpoint here, already archived, and they
       * are not loaded twice.
       */
      const horizon = horizonOf(scope);
      const ops = lines(place(scope, "log.jsonl"));
      return horizon > 0 ? ops.filter((op) => op.seq >= horizon) : ops;
    },
    async appendOps(scope, ops, options) {
      if (ops.length === 0) return;
      const path = place(scope, "log.jsonl");
      /*
       * ONE WRITER (compare-and-set): the head is read from the file's last
       * line, not remembered, so a second process that appended since is
       * seen. The read and the append are not one atomic step across
       * processes; a host running several keeps a scope in a database.
       */
      assertHead(scope, ops, options, () => {
        const newest = lastLine(path);
        if (newest !== undefined) return (JSON.parse(newest) as Operation).seq + 1;
        return horizonOf(scope);
      });
      mkdirSync(dirname(path), { recursive: true });
      appendFileSync(path, ops.map((op) => JSON.stringify(op)).join("\n") + "\n");
    },
    async loadEpochs(scope) {
      return read<Epoch[]>(place(scope, "epochs.json")) ?? [];
    },
    async saveEpochs(scope, epochs) {
      write(place(scope, "epochs.json"), epochs);
    },
    async compact(scope, checkpoint) {
      const at = checkpoint.seq;
      const ops = lines(place(scope, "log.jsonl"));
      const epochs = read<Epoch[]>(place(scope, "epochs.json")) ?? [];
      const held = archiveOf(scope);
      // Keyed, so a compaction run again after a crash archives nothing twice.
      const archivedOps = new Map(held.ops.map((op) => [op.seq, op]));
      for (const op of ops) if (op.seq < at) archivedOps.set(op.seq, op);
      const archivedEpochs = new Map(held.epochs.map((epoch) => [JSON.stringify(epoch), epoch]));
      for (const epoch of epochs) if (epoch.seq < at) archivedEpochs.set(JSON.stringify(epoch), epoch);
      replace(place(scope, join("archive", "log.jsonl")), jsonl([...archivedOps.values()].sort((a, b) => a.seq - b.seq)));
      replace(place(scope, join("archive", "epochs.json")), json([...archivedEpochs.values()]));
      replace(place(scope, "epochs.json"), json([{ ...checkpoint, horizon: true }, ...epochs.filter((epoch) => epoch.seq > at)]));
      replace(place(scope, "log.jsonl"), jsonl(ops.filter((op) => op.seq >= at)));
    },
    async loadArchive(scope) {
      return archiveOf(scope);
    },
    async replaceLog(scope, ops) {
      replace(place(scope, "log.jsonl"), jsonl(ops));
    },
    async replaceArchive(scope, archive) {
      replace(place(scope, join("archive", "log.jsonl")), jsonl(archive.ops));
      replace(place(scope, join("archive", "epochs.json")), json(archive.epochs));
    },
    loadMeta(scope) {
      return read<StoredMeta>(place(scope, "meta.json"));
    },
    saveMeta(scope, meta) {
      write(place(scope, "meta.json"), meta);
    },
  };
}
