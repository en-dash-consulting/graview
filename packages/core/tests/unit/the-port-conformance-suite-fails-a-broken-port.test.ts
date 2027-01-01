import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { checkStoragePort, PORT_CLAIMS } from "../../src/storage/conformance.js";
import { compareKeys, type Bytes, type Key } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import { checkedWrites, formatsOf, holdExpect, type StoragePort } from "../../src/storage/port.js";

/*
 * THE SUITE CATCHES A PORT THAT BREAKS THE CONTRACT (docs/larger-apps.md,
 * D2): each broken port below gets one thing wrong, and the suite must name
 * the claims that thing breaks, and pass the rest. A suite that passed a
 * broken port would let a host's port run core's indexes out of order.
 */

/** A port that gets one thing wrong, the rest from a memory port. */
function brokenPort(wrong: "keeps insertion order" | "applies a batch write by write" | "ignores expect"): StoragePort {
  const inner = memoryPort();
  if (wrong === "keeps insertion order") {
    // A Map keeps its keys in the order they were first set: found at once, scanned in insertion order.
    const entries = new Map<string, readonly [Key, Bytes]>();
    const id = (key: Key) => key.join(",");
    const port: StoragePort = {
      get: (keys) => keys.map((key) => {
        const kept = entries.get(id(key));
        return kept === undefined ? undefined : Uint8Array.from(kept[1]);
      }),
      scan(range) {
        if (!Number.isInteger(range.limit) || range.limit < 0) throw new RangeError("limit");
        const inside = [...entries.values()].filter(([k]) => compareKeys(k, range.from) >= 0 && compareKeys(k, range.to) < 0);
        return (range.reverse ? inside.reverse() : inside).slice(0, range.limit).map(([k, v]) => [Uint8Array.from(k), Uint8Array.from(v)] as const);
      },
      batch(writes, expect) {
        const checked = checkedWrites(writes);
        holdExpect(port, expect);
        for (const write of checked) {
          if ("put" in write) entries.set(id(write.put), [write.put, write.value]);
          else if ("delete" in write) entries.delete(id(write.delete));
          else for (const [name, [k]] of [...entries]) if (compareKeys(k, write.deleteRange.from) >= 0 && compareKeys(k, write.deleteRange.to) < 0) entries.delete(name);
        }
      },
      formats: () => formatsOf(port),
    };
    return port;
  }
  if (wrong === "applies a batch write by write") {
    return { ...inner, batch: (writes, expect) => writes.forEach((write) => inner.batch([write], expect)) };
  }
  return { ...inner, batch: (writes) => inner.batch(writes) };
}

const brokenClaims = (port: () => StoragePort) => checkStoragePort(port).broken.map(({ claim }) => claim);

// Each case runs every claim over a port, as a host would: a minute each, since a loaded runner took past five seconds.
describe("the port's conformance suite", { timeout: 60_000 }, () => {
  it("passes the memory port whole", () => {
    expect(checkStoragePort(() => memoryPort())).toEqual({ held: PORT_CLAIMS.map(({ claim }) => claim), broken: [] });
  });

  it("fails a port that keeps keys in the order they were put, on the order claims and on building the fingerprint's order again", () => {
    expect(brokenClaims(() => brokenPort("keeps insertion order"))).toEqual([
      "a scan answers keys in byte order, shorter first, whatever order they were put in",
      "a reverse scan answers the same range, descending",
      "a range delete removes every key in [from, to) and nothing outside it, and an empty range deletes nothing",
      "ten thousand keys put in one batch scan back in order, and in pages that join up exactly",
      "every byte from 0x00 to 0xFF round-trips in a key, keys that differ only in length are distinct, and core's tuples decode as written",
      // Building the fingerprint's order again reads the records a page at a time in key order, and the history's rebuild a record's moments newest first.
      "a port 0.4.15 wrote pages each seat's history and takes the fingerprint as before, and after a change a build that keeps no history wrote, the history begins again with the next change and the fingerprint's order is rebuilt first",
      "after a change a build that keeps no history wrote, the history's rebuild in steps of a few rows writes that change's moments from the log and reaches back to the first change, and each seat's history is then paged as the store in memory serves it",
    ]);
  });

  it("fails a port that applies a batch write by write, on atomicity, and on core's acts and reads, whose batch it refuses after its first write", () => {
    expect(brokenClaims(() => brokenPort("applies a batch write by write"))).toEqual([
      "a batch holding a write that is not one throws and keeps nothing of the batch",
      "core over the port lets a seat act on a record it sees by `follows` or `reachedFrom`, many records down the chain, as the store in memory does, and holds it to the seq it was asked with",
      "core over the port refuses an act on a record its seat may not see, at every distance, as the store in memory does and in the words it refuses an id nobody holds",
      "core over the port lets a seat act on a record holding, in its own words, the id of a record it may not see, as the store in memory does and as one holding an id nobody holds",
      "core over the port lets a seat act on a record it sees seventy records down a chain of `follows`, as the store in memory does, and refuses one it may not see there in the words it refuses an id nobody holds",
      "core over the port finds a seat's words by the words index as the store in memory finds them, never a record or a field the seat may not see, and pages its history as the store in memory serves the seat its log",
      "core over the port pages a seat's history at any depth, back from the head and forward from the first change, as the store in memory serves the seat its log, reading a page of the first changes in fewer rows than the changes between it and the head",
      "core over the port pages the history of a seat that came by the app's link as the store in memory serves that seat its log",
      "a trim takes the history's moments with the log, keeping nothing of the changes behind the horizon, and the history in front of it is paged as the store in memory serves the seat its log",
      "a change through the port writes no marker row for its history, and a store opened afresh pages each seat's history and takes the fingerprint as the store that wrote it does",
      "right after a trim and after the change that follows it, the port's history begins where it began, each seat's history is paged as the store in memory serves it, and the fingerprint is taken without rebuilding anything",
      "a port 0.4.15 wrote pages each seat's history and takes the fingerprint as before, and after a change a build that keeps no history wrote, the history begins again with the next change and the fingerprint's order is rebuilt first",
      "after a change a build that keeps no history wrote, the history's rebuild in steps of a few rows writes that change's moments from the log and reaches back to the first change, and each seat's history is then paged as the store in memory serves it",
      "core over the port takes the app's fingerprint in steps of any size as core's snapshotHash of the same graph, and another once a record differs",
    ]);
  });

  it("fails a port that ignores what a batch expects of the head, on that claim alone", () => {
    expect(brokenClaims(() => brokenPort("ignores expect"))).toEqual(["a batch that expects a head the port does not keep is refused whole, as StorageHeadMovedError, and changes nothing"]);
  });

  it("names what a broken port did, so a host can read why", () => {
    const report = checkStoragePort(() => brokenPort("ignores expect"));
    expect(report.broken[0]!.why).toMatch(/was not refused/);
  });
});
