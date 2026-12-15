import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { normalizeAppAddress } from "@graview/core/app-address";
import type { AppPlace, AppPlaces } from "@graview/core/check";
import type { Registry } from "./registry.js";
import { repositoryTopOf } from "./repository.js";

/*
 * WHERE THE APPS ON THIS MACHINE LIVE, AS THE HUB'S REGISTRY KNOWS (Graview
 * HQ feature:f-any-record-reference): an app with a checkout in a git
 * repository is `shared` — it travels with the repository — and one whose
 * every checkout is outside any (the Graverse app in `~/.graview/graverse/`)
 * is `personal`, this machine's alone. `graview check` and `serve`/`preview`
 * are handed it by `graview`, so a shared app's relation to a personal one
 * is refused (`@graview/core/check`'s `personalLinks`, `personalLinkRefusal`).
 * Light on purpose: no server, no store, nothing of `@graview/ship`, so a
 * check that asks loads nothing it does not read.
 */

/** The registry file: `GRAVIEW_HOME`'s, else `~/.graview/hub.json`, as the hub keeps it. */
export function registryFile(): string {
  const said = process.env["GRAVIEW_HOME"];
  return join(said !== undefined && said.length > 0 ? said : join(homedir(), ".graview"), "hub.json");
}

const real = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
};

/** Where a folder (or a file in one) lives: in a repository, or outside any. */
export function placeOfFolder(path: string): AppPlace {
  const at = real(path);
  const folder = existsSync(at) && statSync(at).isFile() ? dirname(at) : at;
  return repositoryTopOf(folder) === undefined ? "personal" : "shared";
}

/**
 * WHERE APPS LIVE, FOR THE APP AT `entry` (its declaration, or its folder):
 * that app's own place, and each registered app's — `shared` where any of
 * its checkouts is in a repository, `personal` where none is. An app the
 * registry does not hold is undefined (it may be on Cloud or elsewhere: not
 * this machine's to judge). Undefined where there is no registry, or it
 * cannot be read.
 */
export function appPlacesFor(entry: string, file: string = registryFile()): AppPlaces | undefined {
  let registry: Partial<Registry>;
  try {
    if (!existsSync(file) || statSync(file).size > 4 * 1024 * 1024) return undefined;
    registry = JSON.parse(readFileSync(file, "utf8")) as Partial<Registry>;
  } catch {
    return undefined;
  }
  const places = new Map<string, AppPlace>();
  for (const [address, app] of Object.entries(registry.apps ?? {})) {
    const checkouts = Array.isArray(app?.checkouts) ? app.checkouts : [];
    if (checkouts.length === 0) continue;
    const shared = checkouts.some((checkout) => typeof checkout?.path === "string" && repositoryTopOf(checkout.path) !== undefined);
    places.set(normalizeAppAddress(address) ?? address, shared ? "shared" : "personal");
  }
  return { here: placeOfFolder(entry), placeOf: (address) => places.get(normalizeAppAddress(address) ?? address) };
}
