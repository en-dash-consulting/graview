import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { memoryViews, type KeptViews, type KeptViewsState, type MemoryViewsOptions } from "@graview/core";

export interface FileViewsOptions extends Omit<MemoryViewsOptions, "initial"> {
  /** `false`: a deleted lens of the declaration is left in the file as it stands, neither followed nor changed, for a host whose own changes to the declaration last only as long as it runs (`graview preview --data`). */
  readonly lenses?: false;
}

/**
 * THE VIEWS A PERSON TIDIED, KEPT IN A FILE BESIDE THE STORE (Roadmap
 * f-place-menu-views): `views.json` in the store's own directory — the
 * names hidden, and the views deleted with the day each is gone for good —
 * written whole and moved into place after every change, read once when
 * `graview serve` starts. Not in the op log: hiding a view is about how the
 * app is shown, not a change to its records.
 */
export function fileViews(path: string, options: FileViewsOptions = {}): KeptViews {
  const read = (): Partial<KeptViewsState> => {
    if (!existsSync(path)) return {};
    try {
      return JSON.parse(readFileSync(path, "utf8")) as Partial<KeptViewsState>;
    } catch {
      return {};
    }
  };
  const held = read();
  const followed = (removed: KeptViewsState["removed"]) => (options.lenses === false ? removed.filter((one) => !one.lens) : removed);
  const left = options.lenses === false ? (held.removed ?? []).filter((one) => one.lens) : [];
  const kept = memoryViews({ ...options, initial: { hidden: held.hidden ?? [], removed: followed(held.removed ?? []) } });
  kept.onChange?.(() => {
    const { hidden, removed } = kept.current();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.tmp`, `${JSON.stringify({ hidden, removed: [...followed(removed), ...left] }, null, 2)}\n`);
    renameSync(`${path}.tmp`, path);
  });
  return kept;
}
