import type { AppAddress } from "./address.js";
import { gitFacts, readCheckout } from "./checkout.js";
import { addCheckout, readRegistry, removeFrom, useCheckout, writeRegistry } from "./registry.js";

/*
 * REGISTERING, ONE WAY FOR EVERY DOOR: `graview hub add` with no hub
 * running, and the hub's `/hub/apps` when a page's "Register with local
 * hub" asks, read the folder and write the registry the same way.
 */

export interface RegisterRequest {
  readonly path: string;
  readonly entry?: string;
  readonly data?: string;
  readonly space?: string;
  readonly sameApp?: boolean;
  readonly as?: string;
  readonly roles?: readonly string[];
}

export type Registered = { readonly ok: true; readonly address: AppAddress; readonly said: string; readonly path: string } | { readonly ok: false; readonly said: string };

/** Registers a folder in the registry at `file`, or says why not. */
export async function registerFolder(file: string, request: RegisterRequest): Promise<Registered> {
  let checkout;
  try {
    checkout = await readCheckout(request.path, { ...(request.entry ? { entry: request.entry } : {}), ...(request.data ? { data: request.data } : {}) });
  } catch (error) {
    return { ok: false, said: error instanceof Error ? error.message : String(error) };
  }
  const added = addCheckout(readRegistry(file), checkout, {
    ...(request.space ? { space: request.space } : {}),
    ...(request.sameApp ? { sameApp: true } : {}),
    ...(request.as ? { as: request.as } : {}),
    ...(request.roles ? { roles: request.roles } : {}),
    rootsOf: (path) => gitFacts(path)?.roots,
  });
  if ("refused" in added) return { ok: false, said: added.refused };
  writeRegistry(file, added.registry);
  const note = checkout.built ? "" : ` It is not built yet: run ${checkout.build} in ${checkout.path}.`;
  return { ok: true, address: added.address, said: `${added.said}${note}`, path: checkout.path };
}

export function unregister(file: string, target: string): { readonly ok: boolean; readonly said: string } {
  const removed = removeFrom(readRegistry(file), target);
  if ("refused" in removed) return { ok: false, said: removed.refused };
  writeRegistry(file, removed.registry);
  return { ok: true, said: removed.said };
}

export function useFolder(file: string, path: string): { readonly ok: boolean; readonly said: string } {
  const used = useCheckout(readRegistry(file), path);
  if ("refused" in used) return { ok: false, said: used.refused };
  writeRegistry(file, used.registry);
  return { ok: true, said: used.said };
}
