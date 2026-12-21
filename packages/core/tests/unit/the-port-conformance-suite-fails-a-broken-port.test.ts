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
  const entries: [Key, Bytes][] = [];
  if (wrong === "keeps insertion order") {
    const at = (key: Key) => entries.findIndex(([k]) => compareKeys(k, key) === 0);
    const port: StoragePort = {
      get: (keys) => keys.map((key) => (at(key) >= 0 ? Uint8Array.from(entries[at(key)]![1]) : undefined)),
      scan(range) {
        const inside = entries.filter(([k]) => compareKeys(k, range.from) >= 0 && compareKeys(k, range.to) < 0);
        if (!Number.isInteger(range.limit) || range.limit < 0) throw new RangeError("limit");
        return (range.reverse ? [...inside].reverse() : inside).slice(0, range.limit).map(([k, v]) => [Uint8Array.from(k), Uint8Array.from(v)] as const);
      },
      batch(writes, expect) {
        const checked = checkedWrites(writes);
        holdExpect(port, expect);
        for (const write of checked) {
          if ("put" in write) {
            const i = at(write.put);
            if (i >= 0) entries[i] = [write.put, write.value];
            else entries.push([write.put, write.value]);
          } else if ("delete" in write) {
            const i = at(write.delete);
            if (i >= 0) entries.splice(i, 1);
          } else {
            for (let i = entries.length - 1; i >= 0; i--) if (compareKeys(entries[i]![0], write.deleteRange.from) >= 0 && compareKeys(entries[i]![0], write.deleteRange.to) < 0) entries.splice(i, 1);
          }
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

describe("the port's conformance suite", () => {
  it("passes the memory port whole", () => {
    expect(checkStoragePort(() => memoryPort())).toEqual({ held: PORT_CLAIMS.map(({ claim }) => claim), broken: [] });
  });

  it("fails a port that keeps keys in the order they were put, on the order claims only", () => {
    expect(brokenClaims(() => brokenPort("keeps insertion order"))).toEqual([
      "a scan answers keys in byte order, shorter first, whatever order they were put in",
      "a reverse scan answers the same range, descending",
      "a range delete removes every key in [from, to) and nothing outside it, and an empty range deletes nothing",
      "ten thousand keys put in one batch scan back in order, and in pages that join up exactly",
      "every byte from 0x00 to 0xFF round-trips in a key, keys that differ only in length are distinct, and core's tuples decode as written",
    ]);
  });

  it("fails a port that applies a batch write by write, on atomicity", () => {
    expect(brokenClaims(() => brokenPort("applies a batch write by write"))).toEqual(["a batch holding a write that is not one throws and keeps nothing of the batch"]);
  });

  it("fails a port that ignores what a batch expects of the head, on that claim alone", () => {
    expect(brokenClaims(() => brokenPort("ignores expect"))).toEqual(["a batch that expects a head the port does not keep is refused whole, as StorageHeadMovedError, and changes nothing"]);
  });

  it("names what a broken port did, so a host can read why", () => {
    const report = checkStoragePort(() => brokenPort("ignores expect"));
    expect(report.broken[0]!.why).toMatch(/was not refused/);
  });
});
