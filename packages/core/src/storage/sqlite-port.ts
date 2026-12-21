import type { Bytes, Key } from "./key.js";
import { checkedScan, checkedWrites, formatsOf, holdExpect, type BatchExpect, type ScanRange, type StoragePort, type Write } from "./port.js";

/**
 * The slice of a synchronous SQLite client this port needs: `node:sqlite`'s
 * `DatabaseSync` and better-sqlite3's `Database` both have it. Typed by
 * shape, so core imports neither.
 */
export interface SqlitePortDatabase {
  exec(sql: string): unknown;
  prepare(sql: string): {
    all(...params: unknown[]): unknown[];
    run(...params: unknown[]): unknown;
  };
}

export interface SqlitePortOptions {
  readonly database: SqlitePortDatabase;
  /** The table that holds the app's keys: one app a table. Default `graview_keys`. */
  readonly table?: string;
}

const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

function bytesOf(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return Uint8Array.from(value);
  throw new TypeError("The port's table holds a key or a value that is not a BLOB.");
}

/**
 * A PORT OVER SQLITE: one table of `(k BLOB PRIMARY KEY, v BLOB)`, which
 * SQLite orders as bytes (memcmp, then length), the order `compareKeys`
 * states. A batch is a savepoint, so it is all or none inside a host's own
 * transaction too. Makes its table when absent.
 */
export function sqlitePort(options: SqlitePortOptions): StoragePort {
  const table = options.table ?? "graview_keys";
  if (!TABLE_NAME.test(table)) throw new RangeError(`"${table}" is not a table name this port writes: letters, digits and _, not starting with a digit.`);
  const db = options.database;
  db.exec(`CREATE TABLE IF NOT EXISTS "${table}" (k BLOB PRIMARY KEY NOT NULL, v BLOB NOT NULL) WITHOUT ROWID`);
  const getOne = db.prepare(`SELECT v FROM "${table}" WHERE k = ?`);
  const ascending = db.prepare(`SELECT k, v FROM "${table}" WHERE k >= ? AND k < ? ORDER BY k ASC LIMIT ?`);
  const descending = db.prepare(`SELECT k, v FROM "${table}" WHERE k >= ? AND k < ? ORDER BY k DESC LIMIT ?`);
  const put = db.prepare(`INSERT INTO "${table}" (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`);
  const remove = db.prepare(`DELETE FROM "${table}" WHERE k = ?`);
  const removeRange = db.prepare(`DELETE FROM "${table}" WHERE k >= ? AND k < ?`);

  const port: StoragePort = {
    get(keys) {
      return keys.map((key) => {
        const row = getOne.all(key)[0] as { v: unknown } | undefined;
        return row === undefined ? undefined : bytesOf(row.v);
      });
    },

    scan(range: ScanRange) {
      if (checkedScan(range).empty) return [];
      const rows = (range.reverse ? descending : ascending).all(range.from, range.to, range.limit) as { k: unknown; v: unknown }[];
      return rows.map((row): [Key, Bytes] => [bytesOf(row.k), bytesOf(row.v)]);
    },

    batch(writes: readonly Write[], expect?: BatchExpect) {
      const checked = checkedWrites(writes);
      db.exec("SAVEPOINT graview_batch");
      try {
        holdExpect(port, expect);
        for (const write of checked) {
          if ("put" in write) put.run(write.put, write.value);
          else if ("delete" in write) remove.run(write.delete);
          else removeRange.run(write.deleteRange.from, write.deleteRange.to);
        }
      } catch (error) {
        // Some failures (a full disk, an I/O error) have rolled the whole transaction back already, and the savepoint with it: the error that stopped the batch is the one to say.
        try {
          db.exec("ROLLBACK TO graview_batch");
          db.exec("RELEASE graview_batch");
        } catch {
          // Nothing of the batch is left to take back.
        }
        throw error;
      }
      db.exec("RELEASE graview_batch");
    },

    formats() {
      return formatsOf(port);
    },
  };
  return port;
}
