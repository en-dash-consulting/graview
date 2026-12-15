import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { AppAddress } from "./address.js";
import { registerFolder } from "./register.js";
import { readRegistry } from "./registry.js";
import { GRAVERSE_DOCUMENT } from "./runtime/graverse.js";

/*
 * THE GRAVERSE APP ON THIS MACHINE (Graview HQ feature:f-graverse-app-and-plans):
 * an ordinary app the hub keeps in Graview's own folder (`~/.graview/graverse/`,
 * or `GRAVIEW_HOME`'s), outside any repository, so the registry says it is
 * personal — this machine's alone — and a shared app cannot link to it
 * (`./places.js`). It is written and registered the first time something
 * is kept, never before, and found again by its folder after that.
 */

/** Where the Graverse app's folder is, under Graview's folder. */
export const graverseFolder = (home: string): string => join(home, "graverse");

const real = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
};

/**
 * The Graverse app's address on this machine: the app registered at its
 * folder, or null while there is none. With `make`, its declaration is
 * written (when the folder has none) and the folder registered first.
 * Throws with the registry's sentence when it cannot be registered.
 */
export async function graverseAt(home: string, registryFile: string, make: boolean): Promise<AppAddress | null> {
  const folder = graverseFolder(home);
  const found = (): AppAddress | null => {
    const at = real(folder);
    const apps = readRegistry(registryFile).apps;
    return (Object.keys(apps) as AppAddress[]).find((address) => apps[address]!.checkouts.some((checkout) => real(checkout.path) === at)) ?? null;
  };
  const there = found();
  if (there || !make) return there;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, "app.json");
  if (!existsSync(file)) writeFileSync(file, `${JSON.stringify(GRAVERSE_DOCUMENT, null, 2)}\n`, { mode: 0o600 });
  const registered = await registerFolder(registryFile, { path: folder });
  if (!registered.ok) throw new Error(registered.said);
  return registered.address;
}
