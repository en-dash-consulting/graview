import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { HookStore, StoredHook } from "./host-api.js";

/**
 * THE HOOKS A CLIENT MADE, KEPT IN A FILE BESIDE THE STORE (Graview HQ
 * feature:f-n8n-node): `hooks.json` in the store's own directory, so a
 * workflow turned on before `graview serve` stopped is still sent what
 * happens after it starts again. Read again whenever another process wrote
 * it; written whole, moved into place, and readable by this machine's user
 * alone, since each hook's secret is in it.
 */
export function fileHooks(path: string): HookStore {
  let held: readonly StoredHook[] = [];
  let stamp = -1;
  const fresh = (): readonly StoredHook[] => {
    if (!existsSync(path)) {
      held = [];
      stamp = -1;
      return held;
    }
    const at = statSync(path).mtimeMs;
    if (at !== stamp) {
      try {
        held = (JSON.parse(readFileSync(path, "utf8")) as { hooks?: StoredHook[] }).hooks ?? [];
      } catch {
        // A file somebody broke by hand is read as empty, and written whole again on the next change.
        held = [];
      }
      stamp = at;
    }
    return held;
  };
  const write = (next: readonly StoredHook[]) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.tmp`, `${JSON.stringify({ hooks: next }, null, 2)}\n`, { mode: 0o600 });
    chmodSync(`${path}.tmp`, 0o600);
    renameSync(`${path}.tmp`, path);
    held = next;
    stamp = statSync(path).mtimeMs;
  };
  return {
    all: () => fresh(),
    put: (hook) => write([...fresh().filter((one) => one.id !== hook.id), hook]),
    remove: (id) => {
      const before = fresh();
      if (!before.some((one) => one.id === id)) return false;
      write(before.filter((one) => one.id !== id));
      return true;
    },
  };
}
