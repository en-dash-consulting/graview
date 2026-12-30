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

/** A run of the port's keys in order, with their values: every key of one run is before every key of the next. */
interface Run {
  keys: Key[];
  values: Bytes[];
}

/** How many keys a run holds before it is split in two: what one write moves at most, however many keys the port holds. */
const MOST_IN_A_RUN = 1_024;

/**
 * A PORT IN MEMORY: keys kept sorted in runs of at most `MOST_IN_A_RUN`,
 * found by binary search over the runs and then within one, so a write
 * moves the keys of one run, never every key the port holds. What a page
 * with no server and a test run over, and the shape the file adapter saves
 * whole for local work (D14). It answers copies, so a caller that changes
 * what it was given changes nothing kept.
 */
export function memoryPort(): StoragePort {
  const runs: Run[] = [{ keys: [], values: [] }];

  /** The run a key falls in: the last whose first key is at or before it, or the first. */
  const runOf = (key: Key): number => {
    let lo = 0;
    let hi = runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const first = runs[mid]!.keys[0];
      if (first !== undefined && compareKeys(first, key) <= 0) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - 1);
  };

  /** Where a key is or would be: its run, and its place in it. */
  const placeOf = (key: Key): [number, number] => {
    const run = runOf(key);
    return [run, lowerBound(runs[run]!.keys, key)];
  };

  const put = (key: Key, value: Bytes): void => {
    const [at, place] = placeOf(key);
    const run = runs[at]!;
    if (place < run.keys.length && compareKeys(run.keys[place]!, key) === 0) {
      run.values[place] = value;
      return;
    }
    run.keys.splice(place, 0, key);
    run.values.splice(place, 0, value);
    if (run.keys.length > MOST_IN_A_RUN) {
      const half = run.keys.length >>> 1;
      runs.splice(at + 1, 0, { keys: run.keys.splice(half), values: run.values.splice(half) });
    }
  };

  const remove = (key: Key): void => {
    const [at, place] = placeOf(key);
    const run = runs[at]!;
    if (place < run.keys.length && compareKeys(run.keys[place]!, key) === 0) {
      run.keys.splice(place, 1);
      run.values.splice(place, 1);
      // A run left empty goes, unless it is the only one.
      if (run.keys.length === 0 && runs.length > 1) runs.splice(at, 1);
    }
  };

  const removeRange = (from: Key, to: Key): void => {
    for (let at = runOf(from); at < runs.length; ) {
      const run = runs[at]!;
      if (run.keys.length > 0 && compareKeys(run.keys[0]!, to) >= 0) break;
      const start = lowerBound(run.keys, from);
      const end = lowerBound(run.keys, to);
      run.keys.splice(start, end - start);
      run.values.splice(start, end - start);
      if (run.keys.length === 0 && runs.length > 1) runs.splice(at, 1);
      else at++;
    }
  };

  const port: StoragePort = {
    get(asked) {
      return asked.map((key) => {
        const [at, place] = placeOf(key);
        const run = runs[at]!;
        return place < run.keys.length && compareKeys(run.keys[place]!, key) === 0 ? Uint8Array.from(run.values[place]!) : undefined;
      });
    },

    scan(range: ScanRange) {
      if (checkedScan(range).empty) return [];
      const out: [Key, Bytes][] = [];
      if (range.reverse) {
        // Back from the last key before `to`.
        let [at, place] = placeOf(range.to);
        place--;
        for (;;) {
          while (place < 0) {
            if (--at < 0) return out;
            place = runs[at]!.keys.length - 1;
          }
          const run = runs[at]!;
          const key = run.keys[place]!;
          if (compareKeys(key, range.from) < 0 || out.length >= range.limit) return out;
          out.push([Uint8Array.from(key), Uint8Array.from(run.values[place]!)]);
          place--;
        }
      }
      let [at, place] = placeOf(range.from);
      for (;;) {
        while (at < runs.length && place >= runs[at]!.keys.length) {
          at++;
          place = 0;
        }
        if (at >= runs.length) return out;
        const run = runs[at]!;
        const key = run.keys[place]!;
        if (compareKeys(key, range.to) >= 0 || out.length >= range.limit) return out;
        out.push([Uint8Array.from(key), Uint8Array.from(run.values[place]!)]);
        place++;
      }
    },

    batch(writes: readonly Write[], expect?: BatchExpect) {
      // Everything that can refuse a batch is judged before the first write: after it, nothing throws.
      const checked = checkedWrites(writes);
      holdExpect(port, expect);
      for (const write of checked) {
        if ("put" in write) put(write.put, write.value);
        else if ("delete" in write) remove(write.delete);
        else if (compareKeys(write.deleteRange.from, write.deleteRange.to) < 0) removeRange(write.deleteRange.from, write.deleteRange.to);
      }
    },

    formats() {
      return formatsOf(port);
    },
  };
  return port;
}
