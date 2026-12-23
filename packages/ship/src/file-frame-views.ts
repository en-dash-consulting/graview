import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FRAME_VIEW_NAME, type FrameViewStore, type KeptFrameView } from "./frame-views.js";

/**
 * PUSHED FRAME VIEWS, KEPT IN A FOLDER BESIDE THE STORE (HQ
 * feature:f-frame-view-delivered-whole): `<name>.html`, the page as it was
 * sent, and `<name>.json`, its manifest and when it came, each written whole
 * and moved into place. A view is what its `.json` says: a page with none
 * is not one.
 */
export function fileFrameViews(directory: string): FrameViewStore {
  const at = (name: string, kind: "html" | "json") => {
    if (!FRAME_VIEW_NAME.test(name)) throw new Error(`"${name}" is no frame view's name.`);
    return join(directory, `${name}.${kind}`);
  };
  const write = (file: string, text: string) => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(`${file}.tmp`, text);
    renameSync(`${file}.tmp`, file);
  };
  const held = new Map<string, KeptFrameView>();
  for (const file of existsSync(directory) ? readdirSync(directory).sort() : []) {
    const name = file.slice(0, -".json".length);
    if (!file.endsWith(".json") || !FRAME_VIEW_NAME.test(name) || !existsSync(at(name, "html"))) continue;
    try {
      const view = JSON.parse(readFileSync(at(name, "json"), "utf8")) as KeptFrameView;
      if (view?.name === name && typeof view.manifest === "object" && view.manifest !== null) held.set(name, view);
    } catch {
      // Half a file from a run that was cut: not a view.
    }
  }
  const mark = (view: KeptFrameView) => {
    write(at(view.name, "json"), `${JSON.stringify(view, null, 2)}\n`);
    held.set(view.name, view);
  };
  return {
    list: () => [...held.values()],
    html: (name) => (held.has(name) ? readFileSync(at(name, "html"), "utf8") : undefined),
    put(view, html) {
      write(at(view.name, "html"), html);
      mark(view);
    },
    mark,
    remove(name) {
      if (!held.delete(name)) return;
      rmSync(at(name, "json"), { force: true });
      rmSync(at(name, "html"), { force: true });
    },
  };
}
