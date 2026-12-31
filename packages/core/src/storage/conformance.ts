import { compareKeys, decodeKey, decodeNumber, encodeKey, encodeNumber, EVERY_KEY, type Bytes, type Key, type KeyPart } from "./key.js";
import { formatKey, HEAD_KEY, type StoragePort, type Write } from "./port.js";
import { actsDownALongChain, actsOnASeenRecord, actsOnItsOwnWords, DISTANT, distanceStores, findsAndPagesAsInMemory, fingerprintsAsInMemory, holdsASeenRecordToItsSeq, pagesAVisitorsHistoryAsInMemory, pagesHistoryAtAnyDepth, trimsHistoryWithTheLog, refusesAnUnseenRecord, keepsHistoryWholeWithoutAMark, keepsHistoryWholeAcrossATrim, readsHistoryAsEarlierVersionsLeftIt, rebuildsHistoryBelowWhereItBeganAgain } from "./conformance-acts.js";

/**
 * THE PORT'S CONFORMANCE SUITE (docs/larger-apps.md, D2): the claims a
 * host's `StoragePort` must hold for core to run over it, each a sentence.
 * A host runs it in its own tests:
 *
 * ```ts
 * import { it } from "vitest";
 * import { conformanceSuite } from "@graview/core/storage/conformance";
 * conformanceSuite(() => myPort(), it);
 * ```
 *
 * `makePort` answers a fresh, empty port each time it is called; every claim
 * takes its own. Nothing here imports a test runner: `it` is the host's, and
 * `checkStoragePort` runs the same claims without one.
 */

/** One claim a port holds: its sentence, and a run that throws when the port breaks it. */
export interface PortClaim {
  readonly claim: string;
  readonly run: (makePort: () => StoragePort) => void;
}

/** What `checkStoragePort` found: each claim the port broke, with why. */
export interface PortReport {
  readonly held: readonly string[];
  readonly broken: readonly { readonly claim: string; readonly why: string }[];
}

class Broken extends Error {}

function hold(condition: boolean, why: string): asserts condition {
  if (!condition) throw new Broken(why);
}

const hex = (bytes: Uint8Array | undefined): string => (bytes === undefined ? "undefined" : [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ") || "(empty)");

function sameBytes(found: Uint8Array | undefined, wanted: Uint8Array | undefined, what: string): void {
  hold(found === undefined ? wanted === undefined : wanted !== undefined && found instanceof Uint8Array && compareKeys(found, wanted) === 0, `${what}: found ${hex(found)}, wanted ${hex(wanted)}`);
}

function keysOf(port: StoragePort, range: { from: Key; to: Key; reverse?: boolean; limit?: number }): Key[] {
  return [...port.scan({ from: range.from, to: range.to, reverse: range.reverse, limit: range.limit ?? 1_000_000 })].map(([key]) => key);
}

function sameKeys(found: readonly Key[], wanted: readonly Key[], what: string): void {
  hold(found.length === wanted.length, `${what}: found ${found.length} keys, wanted ${wanted.length} (found ${found.slice(0, 6).map(hex).join(" | ")})`);
  found.forEach((key, i) => sameBytes(key, wanted[i], `${what}, key ${i}`));
}

function refuses(run: () => void, what: string): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Broken(`${what}: it was not refused`);
}

const b = (...bytes: number[]): Key => Uint8Array.from(bytes);
/** Past every key this suite puts, raw bytes up to 0xFF 0xFF 0xFF included: core's own keys lie in `EVERY_KEY`. */
const ALL = { from: new Uint8Array(0), to: Uint8Array.of(0xff, 0xff, 0xff, 0xff) } as const;
const v = (text: string): Bytes => new TextEncoder().encode(text);
const put = (key: Key, value: Bytes = v("")): Write => ({ put: key, value });
const sorted = (keys: readonly Key[]): Key[] => [...keys].sort(compareKeys);

/** Keys that test the byte order where ports get it wrong: 0x00 and 0xFF, a key and its extensions, high bytes against low, and core's tuples. */
const ORDER_KEYS: readonly Key[] = [
  b(0x00),
  b(0x00, 0x00),
  b(0x00, 0xff),
  b(0x01),
  b(0x7f),
  b(0x80),
  b(0xfe, 0xff),
  b(0xff),
  b(0xff, 0x00),
  b(0xff, 0xff, 0xff),
  encodeKey(["K", "task", "a0", "t1"]),
  encodeKey(["K", "task", "a0", "t10"]),
  encodeKey(["K", "task", "a0", "t2"]),
  encodeKey(["K", "task", "a1", "t0"]),
  encodeKey(["F", "task", "due", -1.5, "a0", "t3"]),
  encodeKey(["F", "task", "due", 0, "a0", "t3"]),
  encodeKey(["F", "task", "due", 1e12, "a0", "t3"]),
  encodeKey(["F", "task", "title", { folded: "Apple 2" }, "a0", "t4"]),
  encodeKey(["F", "task", "title", { folded: "apple 10" }, "a0", "t4"]),
  encodeKey(["F", "task", "title", { folded: "Éclair" }, "a0", "t4"]),
];

/** The same keys in a fixed shuffle, so a port that keeps insertion order shows it. */
const SHUFFLED = ORDER_KEYS.map((key, i) => [key, (i * 7919) % 101] as const)
  .sort((x, y) => x[1] - y[1])
  .map(([key]) => key);

/** Every claim, in the order they are run. */
export const PORT_CLAIMS: readonly PortClaim[] = [
  {
    claim: "a key put is got back byte for byte, and a key never put is got as undefined",
    run(make) {
      const port = make();
      port.batch([put(b(1, 2, 3), v("one"))]);
      const [kept, never] = port.get([b(1, 2, 3), b(1, 2)]);
      sameBytes(kept, v("one"), "the key put");
      hold(never === undefined, `a key never put answered ${hex(never)}`);
    },
  },
  {
    claim: "get answers in the order asked, a key asked twice twice, a missing key as undefined in its place",
    run(make) {
      const port = make();
      port.batch([put(b(1), v("a")), put(b(2), v("b")), put(b(3), v("c"))]);
      const found = port.get([b(3), b(9), b(1), b(3)]);
      hold(found.length === 4, `four keys asked answered ${found.length}`);
      sameBytes(found[0], v("c"), "the first asked");
      sameBytes(found[1], undefined, "the missing key");
      sameBytes(found[2], v("a"), "the third asked");
      sameBytes(found[3], v("c"), "the key asked again");
    },
  },
  {
    claim: "a scan answers keys in byte order, shorter first, whatever order they were put in",
    run(make) {
      const port = make();
      for (const key of SHUFFLED) port.batch([put(key, key)]);
      sameKeys(keysOf(port, ALL), sorted(ORDER_KEYS), "the whole scan");
    },
  },
  {
    claim: "a scan answers each key with its own value",
    run(make) {
      const port = make();
      port.batch(SHUFFLED.map((key) => put(key, key)));
      for (const [key, value] of port.scan({ ...ALL, limit: 1000 })) sameBytes(value, key, `the value at ${hex(key)}`);
    },
  },
  {
    claim: "a scan includes its from and leaves out its to",
    run(make) {
      const port = make();
      port.batch([1, 2, 3, 4, 5].map((n) => put(b(n))));
      sameKeys(keysOf(port, { from: b(2), to: b(4) }), [b(2), b(3)], "the scan [2, 4)");
      sameKeys(keysOf(port, { from: b(2, 0), to: b(4, 0) }), [b(3), b(4)], "the scan [2 0, 4 0)");
    },
  },
  {
    claim: "a reverse scan answers the same range, descending",
    run(make) {
      const port = make();
      port.batch(SHUFFLED.map((key) => put(key)));
      sameKeys(keysOf(port, { ...ALL, reverse: true }), sorted(ORDER_KEYS).reverse(), "the whole scan reversed");
      port.batch([1, 2, 3, 4, 5].map((n) => put(b(0x60, n))));
      sameKeys(keysOf(port, { from: b(0x60, 2), to: b(0x60, 5), reverse: true }), [b(0x60, 4), b(0x60, 3), b(0x60, 2)], "the scan [2, 5) reversed");
    },
  },
  {
    claim: "a scan answers at most its limit, from its start forward and from its end in reverse, and none at a limit of 0",
    run(make) {
      const port = make();
      port.batch([1, 2, 3, 4, 5].map((n) => put(b(n))));
      sameKeys(keysOf(port, { from: b(1), to: b(6), limit: 2 }), [b(1), b(2)], "the first two");
      sameKeys(keysOf(port, { from: b(1), to: b(6), limit: 2, reverse: true }), [b(5), b(4)], "the last two");
      sameKeys(keysOf(port, { from: b(1), to: b(6), limit: 0 }), [], "a limit of 0");
      sameKeys(keysOf(port, { from: b(1), to: b(6), limit: 50 }), [1, 2, 3, 4, 5].map((n) => b(n)), "a limit past the end");
    },
  },
  {
    claim: "an empty range answers nothing: from equal to to, from past to, and a range no key lies in",
    run(make) {
      const port = make();
      port.batch([1, 2, 3].map((n) => put(b(n))));
      sameKeys(keysOf(port, { from: b(2), to: b(2) }), [], "from equal to to");
      sameKeys(keysOf(port, { from: b(3), to: b(1) }), [], "from past to");
      sameKeys(keysOf(port, { from: b(3), to: b(1), reverse: true }), [], "from past to, reversed");
      sameKeys(keysOf(port, { from: b(1, 0), to: b(2) }), [], "a range between keys");
      sameKeys(keysOf(make(), ALL), [], "an empty port");
    },
  },
  {
    claim: "a scan refuses a limit that is not a whole number",
    run(make) {
      const port = make();
      for (const limit of [-1, 1.5, Number.NaN]) refuses(() => [...port.scan({ ...ALL, limit })], `a limit of ${limit}`);
    },
  },
  {
    claim: "a put over a kept key replaces its value and keeps one key",
    run(make) {
      const port = make();
      port.batch([put(b(7), v("before"))]);
      port.batch([put(b(7), v("after"))]);
      sameBytes(port.get([b(7)])[0], v("after"), "the key put twice");
      sameKeys(keysOf(port, ALL), [b(7)], "the keys kept");
    },
  },
  {
    claim: "a delete removes its key and leaves its neighbors, and a delete of a key never kept changes nothing",
    run(make) {
      const port = make();
      port.batch([put(b(1)), put(b(2)), put(b(2, 0)), put(b(3))]);
      port.batch([{ delete: b(2) }, { delete: b(9) }]);
      sameKeys(keysOf(port, ALL), [b(1), b(2, 0), b(3)], "the keys left");
    },
  },
  {
    claim: "a range delete removes every key in [from, to) and nothing outside it, and an empty range deletes nothing",
    run(make) {
      const port = make();
      port.batch(SHUFFLED.map((key) => put(key)));
      const from = encodeKey(["K", "task", "a0"]);
      const to = encodeKey(["K", "task", "a1", "t0"]);
      port.batch([{ deleteRange: { from, to } }]);
      sameKeys(keysOf(port, ALL), sorted(ORDER_KEYS).filter((key) => compareKeys(key, from) < 0 || compareKeys(key, to) >= 0), "the keys left");
      const before = keysOf(port, ALL);
      port.batch([{ deleteRange: { from: b(0xff), to: b(0x00) } }, { deleteRange: { from: b(0x01), to: b(0x01) } }]);
      sameKeys(keysOf(port, ALL), before, "after empty range deletes");
    },
  },
  {
    claim: "a range delete over the whole key space leaves the port empty",
    run(make) {
      const port = make();
      const coreKeys = ORDER_KEYS.filter((key) => key[0]! >= 0x10 && key[0]! <= 0x40);
      port.batch([...coreKeys.map((key) => put(key)), put(HEAD_KEY, encodeNumber(4)), put(formatKey("K"), encodeNumber(1))]);
      port.batch([{ deleteRange: EVERY_KEY }]);
      sameKeys(keysOf(port, EVERY_KEY), [], "core's keys left");
    },
  },
  {
    claim: "a batch applies its writes in order",
    run(make) {
      const port = make();
      port.batch([put(b(1), v("first")), put(b(1), v("second")), put(b(2)), { delete: b(2) }, put(b(3)), { deleteRange: { from: b(3), to: b(4) } }, put(b(3, 5), v("after the range"))]);
      sameBytes(port.get([b(1)])[0], v("second"), "a key put twice in one batch");
      sameBytes(port.get([b(2)])[0], undefined, "a key put then deleted");
      sameBytes(port.get([b(3)])[0], undefined, "a key put then range-deleted");
      sameBytes(port.get([b(3, 5)])[0], v("after the range"), "a key put after a range delete over it");
    },
  },
  {
    claim: "a batch holding a write that is not one throws and keeps nothing of the batch",
    run(make) {
      const port = make();
      port.batch([put(b(1), v("kept")), put(b(9), v("kept"))]);
      const bad: readonly unknown[] = [{ put: b(1), value: "not bytes" }, { put: "not bytes", value: v("x") }, { put: new Uint8Array(0), value: v("x") }, { move: b(1) }];
      for (const write of bad) {
        refuses(() => port.batch([put(b(1), v("changed")), put(b(2), v("new")), { delete: b(9) }, { deleteRange: { from: b(0), to: b(0xff) } }, write as Write]), `a batch ending in ${JSON.stringify(write)}`);
        sameBytes(port.get([b(1)])[0], v("kept"), "a key the refused batch put over");
        sameBytes(port.get([b(2)])[0], undefined, "a key the refused batch put");
        sameBytes(port.get([b(9)])[0], v("kept"), "a key the refused batch deleted");
      }
    },
  },
  {
    claim: "a batch that expects the head the port keeps commits, and the head it puts is the next one expected",
    run(make) {
      const port = make();
      port.batch([put(b(1)), put(HEAD_KEY, encodeNumber(3))], { head: 0 });
      sameBytes(port.get([b(1)])[0], v(""), "the key the first batch put");
      port.batch([put(b(2)), put(HEAD_KEY, encodeNumber(5))], { head: 3 });
      const head = port.get([HEAD_KEY])[0];
      hold(head !== undefined && decodeNumber(head) === 5, `the head after two batches is ${head === undefined ? "absent" : decodeNumber(head)}, not 5`);
      port.batch([put(b(3))]);
      sameBytes(port.get([b(3)])[0], v(""), "a batch that expects nothing");
    },
  },
  {
    claim: "a batch that expects a head the port does not keep is refused whole, as StorageHeadMovedError, and changes nothing",
    run(make) {
      const port = make();
      port.batch([put(b(1), v("kept")), put(HEAD_KEY, encodeNumber(3))]);
      for (const head of [0, 2, 4]) {
        const error = refuses(() => port.batch([put(b(1), v("changed")), put(b(2)), put(HEAD_KEY, encodeNumber(head + 1))], { head }), `a batch expecting head ${head} where it is 3`);
        hold(error instanceof Error && error.name === "StorageHeadMovedError", `the refusal is ${error instanceof Error ? error.name : String(error)}, not StorageHeadMovedError`);
        sameBytes(port.get([b(1)])[0], v("kept"), "a key the refused batch put over");
        sameBytes(port.get([b(2)])[0], undefined, "a key the refused batch put");
        sameBytes(port.get([HEAD_KEY])[0], encodeNumber(3), "the head");
      }
      refuses(() => make().batch([put(b(1))], { head: 1 }), "a batch expecting head 1 on an empty port, whose head is 0");
    },
  },
  {
    claim: "formats() answers nothing on an empty port, and each index's version once written",
    run(make) {
      const port = make();
      const none = port.formats();
      hold(Object.keys(none).length === 0, `an empty port's formats are ${JSON.stringify(none)}`);
      port.batch([put(formatKey("K"), encodeNumber(1)), put(formatKey("F"), encodeNumber(2)), put(b(1)), put(HEAD_KEY, encodeNumber(9)), put(encodeKey(["meta", "other"]), encodeNumber(1))]);
      port.batch([put(formatKey("F"), encodeNumber(3))]);
      const formats = port.formats();
      hold(JSON.stringify(Object.entries(formats).sort()) === JSON.stringify([["F", 3], ["K", 1]]), `the formats are ${JSON.stringify(formats)}, not {"F":3,"K":1}`);
    },
  },
  {
    claim: "a value of a megabyte, and an empty value, come back whole",
    run(make) {
      const port = make();
      const large = new Uint8Array(1 << 20);
      for (let i = 0; i < large.length; i++) large[i] = (i * 31 + 7) & 0xff;
      port.batch([put(b(1), large), put(b(2), new Uint8Array(0))]);
      const [got, empty] = port.get([b(1), b(2)]);
      hold(got !== undefined && got.length === large.length, `the large value came back as ${got?.length ?? "nothing"} bytes`);
      sameBytes(got, large, "the large value");
      sameBytes(empty, new Uint8Array(0), "the empty value (kept, not absent)");
    },
  },
  {
    claim: "ten thousand keys put in one batch scan back in order, and in pages that join up exactly",
    run(make) {
      const port = make();
      const keys = Array.from({ length: 10_000 }, (_, i) => encodeKey(["K", "task", `a${(i * 7919) % 10_000}`, `t${i}`]));
      port.batch(keys.map((key) => put(key, key)));
      const wanted = sorted(keys);
      sameKeys(keysOf(port, { ...EVERY_KEY, limit: 20_000 }), wanted, "the whole scan");
      const paged: Key[] = [];
      let from: Key = EVERY_KEY.from;
      for (;;) {
        const page = keysOf(port, { from, to: EVERY_KEY.to, limit: 999 });
        paged.push(...page);
        if (page.length < 999) break;
        const last = page[page.length - 1]!;
        from = Uint8Array.of(...last, 0x00);
      }
      sameKeys(paged, wanted, "the pages joined");
      const backward = keysOf(port, { ...EVERY_KEY, reverse: true, limit: 20_000 });
      sameKeys(backward, [...wanted].reverse(), "the whole scan reversed");
    },
  },
  {
    claim: "every byte from 0x00 to 0xFF round-trips in a key, keys that differ only in length are distinct, and core's tuples decode as written",
    run(make) {
      const port = make();
      const keys = [...Array.from({ length: 256 }, (_, i) => b(0x01, i)), b(0x02), b(0x02, 0x00), b(0x02, 0x00, 0x00)];
      port.batch([...keys].reverse().map((key) => put(key, key)));
      sameKeys(keysOf(port, ALL), sorted(keys), "every byte, every length");
      const tuples: KeyPart[][] = [["records", "t\u0000x"], ["F", "task", "title", { folded: "Ünïcode 😀 12" }, "a0", "t1"], ["N", "kind", "task"], ["log", 42], ["X", null, Uint8Array.of(0, 255, 0)]];
      port.batch(tuples.map((tuple) => put(encodeKey(tuple))));
      for (const tuple of tuples) {
        const key = keysOf(port, { from: encodeKey(tuple), to: Uint8Array.of(...encodeKey(tuple), 0x00), limit: 1 })[0];
        hold(key !== undefined, `the key of ${JSON.stringify(tuple)} was not kept`);
        hold(JSON.stringify(decodeKey(key), (_, x) => (x instanceof Uint8Array ? [...x] : x)) === JSON.stringify(tuple, (_, x) => (x instanceof Uint8Array ? [...x] : x)), `the key of ${JSON.stringify(tuple)} decodes as ${JSON.stringify(decodeKey(key))}`);
      }
    },
  },
  {
    claim: "bytes a caller changes after a put, a get or a scan change nothing the port keeps",
    run(make) {
      const port = make();
      const key = b(5, 5);
      const value = v("kept");
      port.batch([put(key, value)]);
      key[1] = 6;
      value[0] = 0;
      sameBytes(port.get([b(5, 5)])[0], v("kept"), "after the caller changed what it put");
      const got = port.get([b(5, 5)])[0]!;
      got[0] = 0;
      for (const [k, val] of port.scan({ ...ALL, limit: 10 })) {
        k[0] = 0;
        val[0] = 0;
      }
      sameBytes(port.get([b(5, 5)])[0], v("kept"), "after the caller changed what it got and scanned");
      sameKeys(keysOf(port, ALL), [b(5, 5)], "the keys kept");
    },
  },
  {
    claim: "core over the port lets a seat act on a record it sees by `follows` or `reachedFrom`, many records down the chain, as the store in memory does, and holds it to the seq it was asked with",
    run(make) {
      for (const { kind } of DISTANT) {
        const differs = actsOnASeenRecord(distanceStores(make()), kind) ?? holdsASeenRecordToItsSeq(distanceStores(make()), kind);
        hold(differs === undefined, differs ?? "");
      }
    },
  },
  {
    claim: "core over the port refuses an act on a record its seat may not see, at every distance, as the store in memory does and in the words it refuses an id nobody holds",
    run(make) {
      for (const { kind } of DISTANT) {
        const differs = refusesAnUnseenRecord(distanceStores(make()), kind);
        hold(differs === undefined, differs ?? "");
      }
    },
  },
  {
    claim: "core over the port lets a seat act on a record holding, in its own words, the id of a record it may not see, as the store in memory does and as one holding an id nobody holds",
    run(make) {
      for (const kind of ["project", "task", "room"]) {
        const differs = actsOnItsOwnWords(make, kind);
        hold(differs === undefined, differs ?? "");
      }
    },
  },
  {
    claim: "core over the port lets a seat act on a record it sees seventy records down a chain of `follows`, as the store in memory does, and refuses one it may not see there in the words it refuses an id nobody holds",
    run(make) {
      const differs = actsDownALongChain(make, 70);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "core over the port finds a seat's words by the words index as the store in memory finds them, never a record or a field the seat may not see, and pages its history as the store in memory serves the seat its log",
    run(make) {
      const differs = findsAndPagesAsInMemory(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "core over the port pages a seat's history at any depth, back from the head and forward from the first change, as the store in memory serves the seat its log, reading a page of the first changes in fewer rows than the changes between it and the head",
    run(make) {
      const differs = pagesHistoryAtAnyDepth(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "core over the port pages the history of a seat that came by the app's link as the store in memory serves that seat its log",
    run(make) {
      const differs = pagesAVisitorsHistoryAsInMemory(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "a trim takes the history's moments with the log, keeping nothing of the changes behind the horizon, and the history in front of it is paged as the store in memory serves the seat its log",
    run(make) {
      const differs = trimsHistoryWithTheLog(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "a change through the port writes no marker row for its history, and a store opened afresh pages each seat's history and takes the fingerprint as the store that wrote it does",
    run(make) {
      const differs = keepsHistoryWholeWithoutAMark(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "right after a trim and after the change that follows it, the port's history begins where it began, each seat's history is paged as the store in memory serves it, and the fingerprint is taken without rebuilding anything",
    run(make) {
      const differs = keepsHistoryWholeAcrossATrim(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "a port 0.4.15 wrote pages each seat's history and takes the fingerprint as before, and after a change a build that keeps no history wrote, the history begins again with the next change and the fingerprint's order is rebuilt first",
    run(make) {
      const differs = readsHistoryAsEarlierVersionsLeftIt(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "after a change a build that keeps no history wrote, the history's rebuild in steps of a few rows writes that change's moments from the log and reaches back to the first change, and each seat's history is then paged as the store in memory serves it",
    run(make) {
      const differs = rebuildsHistoryBelowWhereItBeganAgain(make);
      hold(differs === undefined, differs ?? "");
    },
  },
  {
    claim: "core over the port takes the app's fingerprint in steps of any size as core's snapshotHash of the same graph, and another once a record differs",
    run(make) {
      const differs = fingerprintsAsInMemory(make);
      hold(differs === undefined, differs ?? "");
    },
  },
];

/**
 * Registers every claim as a test of the host's runner: `test` is vitest's
 * `it` (or any `(name, run) => void`). Each claim runs over a fresh port.
 */
export function conformanceSuite(makePort: () => StoragePort, test: (name: string, run: () => void) => void): void {
  for (const { claim, run } of PORT_CLAIMS) test(`the port: ${claim}`, () => run(makePort));
}

/** Runs every claim without a test runner, and says which held and which broke. */
export function checkStoragePort(makePort: () => StoragePort): PortReport {
  const held: string[] = [];
  const broken: { claim: string; why: string }[] = [];
  for (const { claim, run } of PORT_CLAIMS) {
    try {
      run(makePort);
      held.push(claim);
    } catch (error) {
      broken.push({ claim, why: error instanceof Error ? error.message : String(error) });
    }
  }
  return { held, broken };
}
