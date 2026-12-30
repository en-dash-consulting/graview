import { describe, expect, it } from "vitest";
import { compareKeys, decodeKey, encodeNumber, EVERY_KEY, type Key, type KeyRange } from "../../src/storage/key.js";
import { INDEX_FORMATS, layout, LAYOUT_PREFIXES } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { cursorAfter, cursorKey, NeedRecords } from "../../src/storage/windows.js";

/*
 * THE INDEX KEY LAYOUTS (docs/larger-apps.md, section 2): every index's
 * entries lie in its own range and in no other's, so dropping one index is
 * one range delete (D10); and each index scans in the order the section
 * says it holds.
 */
const within = (key: Key, range: KeyRange) => compareKeys(key, range.from) >= 0 && compareKeys(key, range.to) < 0;
const scanned = (port: ReturnType<typeof memoryPort>, range: KeyRange) => [...port.scan({ ...range, limit: 1000 })].map(([key]) => decodeKey(key));

describe("the index key layouts", () => {
  const entries: Record<string, Key> = {
    records: layout.records.entry("t1"),
    log: layout.log.entry(12),
    K: layout.K.entry("task", "a0", "t1"),
    Ka: layout.K.aside("task", "a0", "t2"),
    E: layout.E.entry("t1", "owner", "out", "a0", "p1"),
    "E#": layout.E.count("t1", "owner", "out"),
    Ek: layout.E.far("p1", "task", "a0", "t1", "owner", "in"),
    "Ek#": layout.E.farCount("p1", "task"),
    "Ekr#": layout.E.farRelationCount("p1", "task", "owner"),
    El: layout.E.linkId("shift-1"),
    EP: layout.EP.entry("task", "owner", "person"),
    F: layout.F.entry("task", "due", 1_700_000_000_000, "a0", "t1"),
    "F#": layout.F.count("task", "state", "open"),
    Fa: layout.F.aside("task", "state", "open", "a0", "t2"),
    C: layout.C.entry("seat-1", "task", "a0", "t1"),
    "C#": layout.C.count("seat-1", "task"),
    Ca: layout.C.aside("seat-1", "task", "a0", "t2"),
    Td: layout.T.term("task", "title", "garden"),
    Tp: layout.T.posting("task", "title", "garden", "t1"),
    Tg: layout.T.trigram("task", "title", "gar", "a0", "t1"),
    Rr: layout.R.rank("t1"),
    Ru: layout.R.updated("task", 1_700_000_000_000, "t1"),
    X: layout.X.entry("other-app/r9", "task", "ref", "t1"),
    V: layout.V.violation("no-orphans", "t1"),
    Vr: layout.V.readBy("p1", "t1"),
    Vs: layout.V.stale("t1"),
    S: layout.S.entry("op7", 12),
    Sk: layout.S.readFor("op9", "op7"),
    Ss: layout.S.stop("op7"),
    Sq: layout.S.seqOf("op7"),
    Sd: layout.S.decline("t1", 12),
    Sr: layout.S.declineName("op9", "t1"),
    Sn: layout.S.named("t1", "op7"),
    Sp: layout.S.pinned(12),
    N: layout.N.kind("task"),
    job: layout.job.entry("migration:v2", "change"),
    meta: layout.head(),
    H: layout.H.moment("t1", 12),
    Hr: layout.H.removed("t1", 12),
    Hl: layout.H.link("t1", 12, "owner t1 p1"),
    Hn: layout.H.named("t1", "p1"),
    Hs: layout.H.spliced("t1"),
    Hq: layout.H.op("op7"),
    Hx: layout.H.trail(7),
    Hc: layout.H.copy("t1", 7),
    Hk: layout.H.since("t1"),
    Z: layout.Z.record("t1"),
  };

  it("begins every index's keys with a name of its own, and every one lies in the key space", () => {
    for (const [name, key] of Object.entries(entries)) {
      expect(decodeKey(key)[0], name).toBe(name);
      expect(within(key, EVERY_KEY), name).toBe(true);
    }
    expect([...LAYOUT_PREFIXES].sort()).toEqual(Object.keys(entries).sort());
    expect(new Set(LAYOUT_PREFIXES).size).toBe(LAYOUT_PREFIXES.length);
  });

  it("drops one index with its own range and leaves every other index's entries", () => {
    const ranges: Record<string, readonly KeyRange[]> = {
      records: [layout.records.all()],
      log: [layout.log.all()],
      K: [layout.K.all(), layout.K.allAside()],
      E: [layout.E.all(), layout.E.counts(), layout.E.allFar(), layout.E.farCounts(), layout.E.farRelationCounts(), layout.E.linkIds()],
      EP: [layout.EP.all()],
      F: [layout.F.all(), layout.F.counts(), layout.F.allAside()],
      C: [layout.C.all(), layout.C.counts(), layout.C.allAside()],
      T: layout.T.allWords(),
      R: layout.R.all(),
      X: [layout.X.all()],
      V: layout.V.all(),
      S: layout.S.all(),
      N: [layout.N.all()],
      H: layout.H.all(),
      Z: [layout.Z.all()],
    };
    const OWNS: Record<string, readonly string[]> = { records: ["records"], log: ["log"], K: ["K", "Ka"], E: ["E", "E#", "Ek", "Ek#", "Ekr#", "El"], EP: ["EP"], F: ["F", "F#", "Fa"], C: ["C", "C#", "Ca"], T: ["Td", "Tp", "Tg"], R: ["Rr", "Ru"], X: ["X"], V: ["V", "Vr", "Vs"], S: ["S", "Sk", "Ss", "Sq", "Sd", "Sr", "Sn", "Sp"], N: ["N"], H: ["H", "Hr", "Hl", "Hn", "Hs", "Hq", "Hx", "Hc", "Hk"], Z: ["Z"] };
    expect(Object.keys(ranges).sort()).toEqual(Object.keys(INDEX_FORMATS).sort());
    for (const [index, own] of Object.entries(ranges)) {
      const port = memoryPort();
      port.batch(Object.values(entries).map((key) => ({ put: key, value: new Uint8Array(0) })));
      port.batch(own.map((range) => ({ deleteRange: range })));
      const left = Object.entries(entries).filter(([, key]) => port.get([key])[0] !== undefined).map(([name]) => name);
      const gone = Object.keys(entries).filter((name) => !left.includes(name));
      expect(gone.sort(), index).toEqual([...OWNS[index]!].sort());
      expect(left).toContain("meta");
      expect(left).toContain("job");
    }
  });

  it("scans K in rank, then id, and pages past a cursor's rank and id", () => {
    const port = memoryPort();
    const ids = [["a2", "t3"], ["a0", "t2"], ["a1", "t9"], ["a0", "t1"]] as const;
    port.batch(ids.map(([rank, id]) => ({ put: layout.K.entry("task", rank, id), value: new Uint8Array(0) })));
    port.batch([{ put: layout.K.entry("person", "a0", "p1"), value: new Uint8Array(0) }]);
    expect(scanned(port, layout.K.ofKind("task")).map((k) => k[3])).toEqual(["t1", "t2", "t9", "t3"]);
    expect(scanned(port, layout.K.after("task", "a0", "t2")).map((k) => k[3])).toEqual(["t9", "t3"]);
  });

  it("scans F's dates as a range of time, and an external id by its prefix", () => {
    const port = memoryPort();
    const day = 86_400_000;
    port.batch([3, 1, 2, 5].map((n) => ({ put: layout.F.entry("task", "due", n * day, "a0", `t${n}`), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.between("task", "due", 2 * day, 5 * day)).map((k) => k[5])).toEqual(["t2", "t3"]);
    port.batch(["gh-12", "gh-9", "jira-1"].map((ext, i) => ({ put: layout.F.entry("task", "external", ext, "a0", `x${i}`), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.prefixed("task", "external", "gh-")).map((k) => k[3])).toEqual(["gh-12", "gh-9"]);
  });

  it("sorts an indexed text field in the folded order", () => {
    const port = memoryPort();
    port.batch(["item 10", "Item 2", "éclair", "Apple"].map((title, i) => ({ put: layout.F.entry("task", "title", { folded: title }, "a0", `t${i}`), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.ofField("task", "title")).map((k) => (k[3] as { folded: string }).folded)).toEqual(["Apple", "éclair", "Item 2", "item 10"]);
  });

  it("cuts a range of folded text by the fold, so case and marks land together", () => {
    const port = memoryPort();
    port.batch(["apple", "B", "b", "Bé", "C", "c"].map((title, i) => ({ put: layout.F.entry("task", "title", { folded: title }, "a0", `t${i}`), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.between("task", "title", { folded: "b" }, { folded: "c" })).map((k) => (k[3] as { folded: string }).folded)).toEqual(["B", "b", "Bé"]);
  });

  it("keeps a text value as written: two cases are two values with two counts", () => {
    expect(compareKeys(layout.F.count("task", "title", { folded: "File" }), layout.F.count("task", "title", { folded: "file" }))).not.toBe(0);
    const port = memoryPort();
    port.batch(["File", "file"].map((title, i) => ({ put: layout.F.entry("task", "title", { folded: title }, "a0", `t${i}`), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.ofValue("task", "title", { folded: "file" })).map((k) => k[5])).toEqual(["t1"]);
  });

  it("keeps a boolean apart from a number, a text and none, false before true", () => {
    const values = [true, 1, { folded: "true" }, null, false, 0] as const;
    const keys = values.map((value) => layout.F.count("project", "published", value));
    expect(new Set(keys.map((key) => key.join())).size).toBe(values.length);
    const port = memoryPort();
    port.batch(values.map((value, i) => ({ put: layout.F.entry("project", "published", value, "a0", `p${i}`), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.ofField("project", "published")).map((k) => k[5])).toEqual(["p3", "p5", "p1", "p2", "p4", "p0"]);
    expect(scanned(port, layout.F.ofValue("project", "published", true)).map((k) => k[5])).toEqual(["p0"]);
  });

  it("reads a declared composite by its leading value, in the order of the next", () => {
    const port = memoryPort();
    const rows = [["open", 3, "t1"], ["done", 1, "t2"], ["open", 1, "t3"], ["open", 2, "t4"]] as const;
    port.batch(rows.map(([state, due, id]) => ({ put: layout.F.entry("task", ["state", "due"], [state, due], "a0", id), value: new Uint8Array(0) })));
    expect(scanned(port, layout.F.ofValue("task", ["state", "due"], ["open"])).map((k) => k[6])).toEqual(["t3", "t4", "t1"]);
    expect(scanned(port, layout.F.between("task", ["state", "due"], 2, 4, ["open"])).map((k) => k[6])).toEqual(["t4", "t1"]);
    expect(compareKeys(layout.F.count("task", ["state", "due"], ["open"]), layout.F.count("task", "state", "open"))).not.toBe(0);
  });

  it("reads the log a page at a time between two seqs", () => {
    const port = memoryPort();
    port.batch([0, 1, 2, 10, 11].map((seq) => ({ put: layout.log.entry(seq), value: encodeNumber(seq) })));
    expect(scanned(port, layout.log.between(1, 11)).map((k) => k[1])).toEqual([1, 2, 10]);
  });
});

describe("what a windowed read answers", () => {
  it("carries a cursor's key across the wire as text and back byte for byte", () => {
    const key = layout.K.entry("task", "a0", "t\u0000😀");
    const cursor = cursorAfter(key, 42);
    expect(JSON.parse(JSON.stringify(cursor))).toEqual(cursor);
    expect(cursor.after).toMatch(/^[A-Za-z0-9_-]*$/);
    expect(cursorKey(cursor, layout.K.ofKind("task"))).toEqual(key);
  });

  it("refuses a cursor handed back for a range its key is not in", () => {
    const cursor = cursorAfter(layout.K.entry("person", "a0", "p1"), 42);
    expect(() => cursorKey(cursor, layout.K.ofKind("task"))).toThrow(/outside/);
    expect(() => cursorKey({ after: "not base64url!", asOf: 1 }, layout.K.ofKind("task"))).toThrow(/base64url/);
  });

  it("names what a draw missed in NeedRecords", () => {
    const miss = new NeedRecords([{ record: "t1" }, { window: { window: "record", id: "p1", neighbors: 20 } }]);
    expect(miss.name).toBe("NeedRecords");
    expect(miss.needs).toHaveLength(2);
    expect(miss.message).toMatch(/2 things outside its windows/);
  });
});
