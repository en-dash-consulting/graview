// What `tsc` does not carry into dist: each node's icons and codex file, and the credentials' icons, as n8n reads them beside the compiled node.
import { cpSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const carried = (name) => name.endsWith(".svg") || name.endsWith(".png") || name.endsWith(".node.json");
function copy(from, to) {
  for (const name of readdirSync(from)) {
    const path = join(from, name);
    if (statSync(path).isDirectory()) copy(path, join(to, name));
    else if (carried(name)) cpSync(path, join(to, name));
  }
}
copy(join(here, "nodes"), join(here, "dist", "nodes"));
copy(join(here, "icons"), join(here, "dist", "icons"));
