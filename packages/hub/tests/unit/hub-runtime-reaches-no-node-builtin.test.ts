import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/*
 * @graview/hub/runtime RUNS WHERE A WORKER RUNS. The fan-out, the in-app end
 * and route's matching are the framework's on both hosts, and Graview Cloud
 * runs them in a Worker and an app room: nothing they reach may be a `node:`
 * builtin. And the in-app end is importable alone, so a room's bundle carries
 * what it runs and none of the fan-out, the merge or the cursor.
 */

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, "../../dist/runtime");

function reached(entry: string): Map<string, string> {
  const found = new Map<string, string>();
  const walk = (file: string) => {
    if (found.has(file)) return;
    const source = readFileSync(file, "utf8");
    found.set(file, source);
    for (const match of source.matchAll(/from\s+"(\.[^"]+)"/g)) walk(resolve(dirname(file), match[1]!));
  };
  walk(resolve(dist, entry));
  return found;
}

describe.runIf(existsSync(resolve(dist, "index.js")))("hub/runtime", () => {
  it("reaches no node builtin, from either entry", () => {
    for (const entry of ["index.js", "in-app.js"]) {
      const offenders = [...reached(entry)].flatMap(([file, source]) => [...source.matchAll(/from\s+"(node:[^"]+)"/g)].map((m) => `${file.slice(dist.length + 1)} → ${m[1]}`));
      expect(offenders, entry).toEqual([]);
      for (const [file, source] of reached(entry)) expect(source.startsWith("#!"), file).toBe(false);
    }
  });

  it("reaches none of the fan-out, the merge or the cursor from the in-app end", () => {
    const files = [...reached("in-app.js").keys()].map((file) => file.slice(dist.length + 1)).sort();
    expect(files).toEqual(["hash.js", "in-app.js", "shape.js", "words.js"]);
  });
});
