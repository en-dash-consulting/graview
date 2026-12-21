import type { GraphEdge, GraphSnapshot, AnyGraphNode } from "../graph/types.js";
import type { Epoch } from "../ops/log.js";
import type { Operation } from "../ops/types.js";
import { assertHead, type PersistenceAdapter } from "./types.js";

/**
 * PERSISTENCE OVER PLAIN SQL — one synchronous `exec` (FR-09).
 *
 * The shape a Durable Object's storage already has (`ctx.storage.sql`
 * passes as it is) and better-sqlite3 has once `sqlFromDatabase` wraps it:
 * one statement in, its rows out. Nothing else is asked of the database, so
 * the adapter runs wherever SQLite does — a Worker, Node, Deno — and no
 * native module is ever imported here.
 */
export interface SqlExec {
  /** Runs ONE statement with `?` parameters; the rows, iterable, when it reads any. */
  exec(sql: string, ...params: unknown[]): Iterable<unknown>;
}

export interface SqlAdapterOptions {
  readonly sql: SqlExec;
  /**
   * Runs `fn` as one transaction, so a snapshot is rewritten all or nothing.
   * A Durable Object passes `(fn) => ctx.storage.transactionSync(fn)`;
   * `sqlFromDatabase` supplies better-sqlite3's. Absent, `fn` simply runs.
   */
  readonly transaction?: <T>(fn: () => T) => T;
  /** Defaults match the household example's existing tables exactly. */
  readonly nodeTable?: string;
  readonly edgeTable?: string;
  readonly opTable?: string;
  /** The framework's epochs (FR-27), live and archived: `graview_epochs`. */
  readonly epochTable?: string;
  /** The ops a compaction moved behind the undo horizon (FR-23): `graview_ops_archive`. */
  readonly archiveTable?: string;
  /** Column holding the scope key (the household example: `household_id`). */
  readonly scopeColumn?: string;
  /** Creates the tables when absent. Off by default: never touch an app's schema. */
  readonly createTables?: boolean;
}

/**
 * Reads and writes an app's `graph_nodes` / `graph_edges` tables, and the
 * framework's own op table, through `exec` alone. `data` is schemaless JSON
 * on disk and becomes a typed node on the way in, validated by the schema
 * registry when the snapshot is loaded into a Graph.
 */
export function createSqlAdapter(options: SqlAdapterOptions): PersistenceAdapter<string> {
  const { sql } = options;
  const transaction = options.transaction ?? (<T>(fn: () => T): T => fn());
  const nodeTable = options.nodeTable ?? "graph_nodes";
  const edgeTable = options.edgeTable ?? "graph_edges";
  const opTable = options.opTable ?? "graview_ops";
  const epochTable = options.epochTable ?? "graview_epochs";
  const archiveTable = options.archiveTable ?? "graview_ops_archive";
  const scope = options.scopeColumn ?? "household_id";
  const rows = <T>(statement: string, ...params: unknown[]): T[] => [...sql.exec(statement, ...params)] as T[];
  const run = (statement: string, ...params: unknown[]): void => {
    // Drained, so a lazy cursor (a Durable Object's) has really run.
    for (const _ of sql.exec(statement, ...params)) void _;
  };

  /*
   * A LINK'S OWN ID AND DATA (reserved, Roadmap f-1-0-edge-fields) live in
   * the edge table's optional `data` column, as JSON — `{ id?, data? }` —
   * and only when a link carries either. An app's table without the column
   * reads and writes links as it always did; a link that carries them is
   * refused there rather than kept without them.
   */
  let edgeData: boolean | undefined;
  const hasEdgeData = (): boolean => {
    if (edgeData !== undefined) return edgeData;
    try {
      rows(`SELECT data FROM ${edgeTable} LIMIT 0`);
      return (edgeData = true);
    } catch {
      return (edgeData = false);
    }
  };
  const extraOf = (edge: GraphEdge): string | null =>
    edge.id === undefined && edge.data === undefined ? null : JSON.stringify({ id: edge.id, data: edge.data });

  const createOpTable = `CREATE TABLE IF NOT EXISTS ${opTable} (
    ${scope} TEXT NOT NULL, seq INTEGER NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (${scope}, seq))`;
  /*
   * THE FRAMEWORK'S OTHER TABLES, beside the op table and as much its own:
   * the epochs the log folds from (`archived` 0), the epochs and ops a
   * compaction moved behind the undo horizon (`archived` 1, and the archive
   * table, shaped like the op table). A normal open reads neither archive.
   */
  const createEpochTable = `CREATE TABLE IF NOT EXISTS ${epochTable} (
    ${scope} TEXT NOT NULL, archived INTEGER NOT NULL, position INTEGER NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (${scope}, archived, position))`;
  const createArchiveTable = `CREATE TABLE IF NOT EXISTS ${archiveTable} (
    ${scope} TEXT NOT NULL, seq INTEGER NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (${scope}, seq))`;

  if (options.createTables) {
    run(`CREATE TABLE IF NOT EXISTS ${nodeTable} (
      ${scope} TEXT NOT NULL, id TEXT NOT NULL,
      kind TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY (${scope}, id))`);
    run(`CREATE TABLE IF NOT EXISTS ${edgeTable} (
      ${scope} TEXT NOT NULL, position INTEGER NOT NULL,
      kind TEXT NOT NULL, from_id TEXT NOT NULL, to_id TEXT NOT NULL, data TEXT,
      PRIMARY KEY (${scope}, position))`);
    // A table made before a link could carry an id and data (1.0) gains the column; one that has it says so, and is left as it is.
    if (!hasEdgeData()) run(`ALTER TABLE ${edgeTable} ADD COLUMN data TEXT`), (edgeData = true);
    run(createOpTable);
    run(createEpochTable);
    run(createArchiveTable);
  }

  /**
   * The op table is the framework's own, not the app's, so it is created on
   * demand. The node and edge tables are the app's and are never touched
   * unless `createTables` explicitly asks for them.
   */
  let opTableReady = false;
  function ensureOpTable(): void {
    if (opTableReady) return;
    run(createOpTable);
    run(createEpochTable);
    run(createArchiveTable);
    opTableReady = true;
  }
  const epochsOf = (key: string, archived: 0 | 1): Epoch[] =>
    rows<{ data: string }>(`SELECT data FROM ${epochTable} WHERE ${scope} = ? AND archived = ? ORDER BY position ASC`, key, archived).map(
      (row) => JSON.parse(row.data) as Epoch,
    );
  const writeEpochs = (key: string, archived: 0 | 1, epochs: readonly Epoch[], from = 0): void => {
    epochs.forEach((epoch, index) => {
      run(`INSERT INTO ${epochTable} (${scope}, archived, position, data) VALUES (?, ?, ?, ?)`, key, archived, from + index, JSON.stringify(epoch));
    });
  };

  const insertNode = (key: string, node: AnyGraphNode): void => {
    run(`INSERT INTO ${nodeTable} (${scope}, id, kind, data) VALUES (?, ?, ?, ?)`, key, node.id, node.kind, JSON.stringify(node));
  };
  const insertEdge = (key: string, edge: GraphEdge, position: number): void => {
    const extra = extraOf(edge);
    if (extra === null) {
      run(`INSERT INTO ${edgeTable} (${scope}, position, kind, from_id, to_id) VALUES (?, ?, ?, ?, ?)`, key, position, edge.kind, edge.from, edge.to);
      return;
    }
    if (!hasEdgeData()) throw new Error(`${edgeTable} has no "data" column to keep a link's id and data in`);
    run(`INSERT INTO ${edgeTable} (${scope}, position, kind, from_id, to_id, data) VALUES (?, ?, ?, ?, ?, ?)`, key, position, edge.kind, edge.from, edge.to, extra);
  };

  const clear = (key: string) => {
    run(`DELETE FROM ${edgeTable} WHERE ${scope} = ?`, key);
    run(`DELETE FROM ${nodeTable} WHERE ${scope} = ?`, key);
  };

  return {
    name: "sqlite",
    async load(key) {
      const nodeRows = rows<{ id: string; kind: string; data: string }>(`SELECT id, kind, data FROM ${nodeTable} WHERE ${scope} = ?`, key);
      if (nodeRows.length === 0) return null;
      const edgeRows = rows<{ kind: string; from_id: string; to_id: string; data?: string | null }>(
        // Every column, so a table with `data` hands it back and one without reads as it always did — no statement to ask which.
        `SELECT * FROM ${edgeTable} WHERE ${scope} = ? ORDER BY position ASC`,
        key,
      );
      const nodes: AnyGraphNode[] = nodeRows.map((row) => {
        const parsed = JSON.parse(row.data) as AnyGraphNode;
        // `id` and `kind` live in columns as well as the JSON blob; the
        // columns win so a row is never internally inconsistent.
        return { ...parsed, id: row.id, kind: row.kind };
      });
      const edges: GraphEdge[] = edgeRows.map((row) => ({ kind: row.kind, from: row.from_id, to: row.to_id, ...(row.data ? (JSON.parse(row.data) as Pick<GraphEdge, "id" | "data">) : {}) }));
      return { nodes, edges };
    },
    async save(key, snapshot: GraphSnapshot) {
      transaction(() => {
        clear(key);
        for (const node of snapshot.nodes) insertNode(key, node);
        snapshot.edges.forEach((edge, position) => insertEdge(key, edge, position));
      });
    },
    /*
     * WHAT ONE CHANGE TOUCHED, AS ROWS (Graview HQ
     * feature:f-live-write-costs-what-it-touches): the records and links it
     * took out deleted, each record it wrote updated where its row stands
     * or added after the rest, each link it made added after the rest — so
     * the rows read back in the order a whole save writes them.
     */
    async saveTouched(key, change) {
      transaction(() => {
        for (const id of change.removed) run(`DELETE FROM ${nodeTable} WHERE ${scope} = ? AND id = ?`, key, id);
        for (const edge of change.unlinked) run(`DELETE FROM ${edgeTable} WHERE ${scope} = ? AND kind = ? AND from_id = ? AND to_id = ?`, key, edge.kind, edge.from, edge.to);
        for (const node of change.upserted) {
          if (rows(`SELECT id FROM ${nodeTable} WHERE ${scope} = ? AND id = ?`, key, node.id).length > 0) run(`UPDATE ${nodeTable} SET kind = ?, data = ? WHERE ${scope} = ? AND id = ?`, node.kind, JSON.stringify(node), key, node.id);
          else insertNode(key, node);
        }
        if (change.linked.length === 0) return;
        const [last] = rows<{ position: number | null }>(`SELECT MAX(position) AS position FROM ${edgeTable} WHERE ${scope} = ?`, key);
        let position = last?.position === null || last?.position === undefined ? -1 : Number(last.position);
        for (const edge of change.linked) {
          // A link already held is changed where it stands; one not held is added after the rest.
          const [held] = rows<{ position: number }>(`SELECT position FROM ${edgeTable} WHERE ${scope} = ? AND kind = ? AND from_id = ? AND to_id = ?`, key, edge.kind, edge.from, edge.to);
          if (!held) {
            insertEdge(key, edge, ++position);
            continue;
          }
          const extra = extraOf(edge);
          if (extra !== null && !hasEdgeData()) throw new Error(`${edgeTable} has no "data" column to keep a link's id and data in`);
          if (hasEdgeData()) run(`UPDATE ${edgeTable} SET data = ? WHERE ${scope} = ? AND position = ?`, extra, key, held.position);
        }
      });
    },
    async delete(key) {
      ensureOpTable();
      transaction(() => {
        clear(key);
        // A deleted scope is gone with its history, as in every other adapter.
        for (const table of [opTable, epochTable, archiveTable]) run(`DELETE FROM ${table} WHERE ${scope} = ?`, key);
      });
    },
    async loadLog(key) {
      ensureOpTable();
      return rows<{ data: string }>(`SELECT data FROM ${opTable} WHERE ${scope} = ? ORDER BY seq ASC`, key).map(
        (row) => JSON.parse(row.data) as Operation,
      );
    },
    async appendOps(key, ops, options) {
      if (ops.length === 0) return;
      ensureOpTable();
      transaction(() => {
        // Read and written in one transaction: a second writer at the same head finds it moved (compare-and-set).
        assertHead(key, ops, options, () => {
          const [newest] = rows<{ seq: number | null }>(`SELECT MAX(seq) AS seq FROM ${opTable} WHERE ${scope} = ?`, key);
          if (newest?.seq !== null && newest?.seq !== undefined) return Number(newest.seq) + 1;
          return [...epochsOf(key, 0)].reverse().find((epoch) => epoch.horizon)?.seq ?? 0;
        });
        for (const op of ops) run(`INSERT OR REPLACE INTO ${opTable} (${scope}, seq, data) VALUES (?, ?, ?)`, key, op.seq, JSON.stringify(op));
      });
    },
    async loadEpochs(key) {
      ensureOpTable();
      return epochsOf(key, 0);
    },
    async saveEpochs(key, epochs) {
      ensureOpTable();
      transaction(() => {
        run(`DELETE FROM ${epochTable} WHERE ${scope} = ? AND archived = 0`, key);
        writeEpochs(key, 0, epochs);
      });
    },
    async compact(key, checkpoint) {
      ensureOpTable();
      transaction(() => {
        run(`INSERT OR REPLACE INTO ${archiveTable} (${scope}, seq, data) SELECT ${scope}, seq, data FROM ${opTable} WHERE ${scope} = ? AND seq < ?`, key, checkpoint.seq);
        run(`DELETE FROM ${opTable} WHERE ${scope} = ? AND seq < ?`, key, checkpoint.seq);
        const live = epochsOf(key, 0);
        writeEpochs(key, 1, live.filter((epoch) => epoch.seq < checkpoint.seq), epochsOf(key, 1).length);
        run(`DELETE FROM ${epochTable} WHERE ${scope} = ? AND archived = 0`, key);
        writeEpochs(key, 0, [{ ...checkpoint, horizon: true }, ...live.filter((epoch) => epoch.seq > checkpoint.seq)]);
      });
    },
    async loadArchive(key) {
      ensureOpTable();
      return {
        ops: rows<{ data: string }>(`SELECT data FROM ${archiveTable} WHERE ${scope} = ? ORDER BY seq ASC`, key).map((row) => JSON.parse(row.data) as Operation),
        epochs: epochsOf(key, 1),
      };
    },
    async replaceLog(key, ops) {
      ensureOpTable();
      transaction(() => {
        run(`DELETE FROM ${opTable} WHERE ${scope} = ?`, key);
        for (const op of ops) run(`INSERT INTO ${opTable} (${scope}, seq, data) VALUES (?, ?, ?)`, key, op.seq, JSON.stringify(op));
      });
    },
    async replaceArchive(key, archive) {
      ensureOpTable();
      transaction(() => {
        run(`DELETE FROM ${archiveTable} WHERE ${scope} = ?`, key);
        for (const op of archive.ops) run(`INSERT INTO ${archiveTable} (${scope}, seq, data) VALUES (?, ?, ?)`, key, op.seq, JSON.stringify(op));
        run(`DELETE FROM ${epochTable} WHERE ${scope} = ? AND archived = 1`, key);
        writeEpochs(key, 1, archive.epochs);
      });
    },
  };
}
