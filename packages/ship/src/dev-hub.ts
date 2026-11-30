import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { fromThisApp, openDoors, probeWithoutKey, sendJson, DOOR_LOCKED, type DevServerPlugin } from "./door.js";
import { checkoutOf, localHubDoor } from "./local-hub.js";

/**
 * "REGISTER WITH LOCAL HUB" IN DEVELOPMENT (FR-242): the dev server's door
 * at `/__graview/hub`, which a page's menu item knocks at
 * (`localHubAction` of `@graview/ship/browser`). It registers the checkout
 * the dev server runs in with the local hub, asking with the key this
 * machine's user keeps; the page never holds it. Serve only, like the
 * other doors; a build carries none of it.
 */
export const DEV_HUB_PATH = "/__graview/hub";

export interface DevHubOptions {
  /** The checkout to register: the nearest folder with a package.json above the dev server's root, unsaid. */
  readonly checkout?: string;
  readonly path?: string;
}

/** The door's handler, for a server that is not Vite's. */
export function devHubHandler(options: DevHubOptions & { readonly root?: string } = {}) {
  const path = options.checkout ?? checkoutOf(resolve(options.root ?? process.cwd(), "package.json")).path;
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    /* A page without the door's key asking whether it is here is told it is not, never a 403 in its console. */
    if (!fromThisApp(req)) return probeWithoutKey(req) ? sendJson(res, 200, { available: false }) : sendJson(res, 403, { error: DOOR_LOCKED });
    const answered = await localHubDoor(req.method ?? "GET", { path });
    sendJson(res, answered.status, answered.body);
  };
}

/** The dev server's door to the local hub. */
export function devHub(options: DevHubOptions = {}): DevServerPlugin {
  return {
    name: "graview:dev-hub",
    apply: "serve",
    configureServer(server) {
      openDoors(server);
      const handler = devHubHandler({ ...options, root: (server.config as { root?: string } | undefined)?.root ?? process.cwd() });
      server.middlewares.use(options.path ?? DEV_HUB_PATH, (req, res) => {
        void handler(req, res);
      });
    },
  };
}
