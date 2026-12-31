import "@graview/core/serving";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { conformanceSuite } from "../../src/storage/conformance.js";
import { encodeKey } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";

/*
 * BOTH PORTS CORE SHIPS ARE PORTS (docs/larger-apps.md, section 8's 0.4.0
 * row): the memory port and a SQLite port over `node:sqlite` each pass the
 * whole conformance suite, as a host's own port would be asked to.
 */
describe("the memory port", () => {
  conformanceSuite(() => memoryPort(), it);
});

describe("the SQLite port over node:sqlite", () => {
  conformanceSuite(() => sqlitePort({ database: new DatabaseSync(":memory:") }), it);

  it("keeps a batch all or none inside the host's own transaction, and leaves that transaction open", () => {
    const database = new DatabaseSync(":memory:");
    const port = sqlitePort({ database });
    database.exec("BEGIN");
    port.batch([{ put: Uint8Array.of(1), value: Uint8Array.of(1) }]);
    expect(() => port.batch([{ put: Uint8Array.of(2), value: Uint8Array.of(2) }], { head: 7 })).toThrow(/head/);
    database.exec("COMMIT");
    expect(port.get([Uint8Array.of(1), Uint8Array.of(2)])).toEqual([Uint8Array.of(1), undefined]);
  });

  it("keeps two apps apart in two tables of one database", () => {
    const database = new DatabaseSync(":memory:");
    const one = sqlitePort({ database, table: "app_one" });
    const two = sqlitePort({ database, table: "app_two" });
    one.batch([{ put: encodeKey(["records", "r1"]), value: Uint8Array.of(1) }]);
    expect(two.get([encodeKey(["records", "r1"])])).toEqual([undefined]);
    expect(() => sqlitePort({ database, table: 'x"; DROP TABLE app_one; --' })).toThrow(/table name/);
  });

  it("is kept across reopening the database file", async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "graview-port-"));
    try {
      const file = join(dir, "app.db");
      const first = new DatabaseSync(file);
      sqlitePort({ database: first }).batch([{ put: Uint8Array.of(9), value: Uint8Array.of(4, 2) }]);
      first.close();
      const again = new DatabaseSync(file);
      expect(sqlitePort({ database: again }).get([Uint8Array.of(9)])).toEqual([Uint8Array.of(4, 2)]);
      again.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
