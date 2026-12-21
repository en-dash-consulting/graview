import { compareKeys, type Bytes, type Key } from "./key.js";
import { checkedScan, checkedWrites, formatsOf, holdExpect, type BatchExpect, type ScanRange, type StoragePort, type Write } from "./port.js";

/** The first index whose key is at or past `key`. */
function lowerBound(keys: readonly Key[], key: Key): number {
  let lo = 0;
  let hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (compareKeys(keys[mid]!, key) < 0) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * A PORT IN MEMORY: keys kept sorted, found by binary search. What a page
 * with no server and a test run over, and the shape the file adapter saves
 * whole for local work (D14). It answers copies, so a caller that changes
 * what it was given changes nothing kept.
 */
export function memoryPort(): StoragePort {
  const keys: Key[] = [];
  const values: Bytes[] = [];

  const port: StoragePort = {
    get(asked) {
      return asked.map((key) => {
        const at = lowerBound(keys, key);
        return at < keys.length && compareKeys(keys[at]!, key) === 0 ? Uint8Array.from(values[at]!) : undefined;
      });
    },

    scan(range: ScanRange) {
      if (checkedScan(range).empty) return [];
      const start = lowerBound(keys, range.from);
      const end = lowerBound(keys, range.to);
      const out: [Key, Bytes][] = [];
      if (range.reverse) for (let i = end - 1; i >= start && out.length < range.limit; i--) out.push([Uint8Array.from(keys[i]!), Uint8Array.from(values[i]!)]);
      else for (let i = start; i < end && out.length < range.limit; i++) out.push([Uint8Array.from(keys[i]!), Uint8Array.from(values[i]!)]);
      return out;
    },

    batch(writes: readonly Write[], expect?: BatchExpect) {
      // Everything that can refuse a batch is judged before the first write: after it, nothing throws.
      const checked = checkedWrites(writes);
      holdExpect(port, expect);
      for (const write of checked) {
        if ("put" in write) {
          const at = lowerBound(keys, write.put);
          if (at < keys.length && compareKeys(keys[at]!, write.put) === 0) values[at] = write.value;
          else {
            keys.splice(at, 0, write.put);
            values.splice(at, 0, write.value);
          }
        } else if ("delete" in write) {
          const at = lowerBound(keys, write.delete);
          if (at < keys.length && compareKeys(keys[at]!, write.delete) === 0) {
            keys.splice(at, 1);
            values.splice(at, 1);
          }
        } else if (compareKeys(write.deleteRange.from, write.deleteRange.to) < 0) {
          const start = lowerBound(keys, write.deleteRange.from);
          const end = lowerBound(keys, write.deleteRange.to);
          keys.splice(start, end - start);
          values.splice(start, end - start);
        }
      }
    },

    formats() {
      return formatsOf(port);
    },
  };
  return port;
}
