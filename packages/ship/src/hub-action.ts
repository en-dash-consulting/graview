/*
 * "REGISTER WITH LOCAL HUB", AS A PAGE OFFERS IT (FR-242): one row for
 * the app's part of the one menu, which asks the page's own server's door
 * (`/graview/hub` on `graview preview`, `/__graview/hub` on the dev
 * server) and says what became of it. The server asks the hub with the
 * key this machine's user keeps; the page never holds it. Once the app is
 * registered the item says "Remove from local hub".
 */

/** The item, in the shape of an item of the one menu (`BarMenuItem`). */
export interface LocalHubAction {
  readonly label: string;
  onSelect(): void;
}

export const REGISTER_WITH_LOCAL_HUB = "Register with local hub";
export const REMOVE_FROM_LOCAL_HUB = "Remove from local hub";

export interface LocalHubActionOptions {
  /** The page's own server's door: `/graview/hub` on a preview, `/__graview/hub` on the dev server. */
  readonly door: string;
  /** Says a sentence to the person: what was registered, or how to start a hub. */
  readonly say: (sentence: string, tone: "good" | "warn") => void;
  /** Hands the item back once it has changed (Register became Remove, say). */
  readonly changed: (action: LocalHubAction) => void;
  readonly fetch?: typeof fetch;
}

/**
 * The item, once the door says it is there; undefined when the page's
 * server has no such door (a hosted page, a build), so nothing is offered.
 */
export async function localHubAction(options: LocalHubActionOptions): Promise<LocalHubAction | undefined> {
  const send = options.fetch ?? fetch;
  let registered: boolean;
  try {
    const answered = await send(options.door, { headers: { accept: "application/json" } });
    if (!answered.ok) return undefined;
    const body = (await answered.json()) as { available?: boolean; registered?: boolean };
    if (body.available !== true) return undefined;
    registered = body.registered === true;
  } catch {
    return undefined;
  }
  const item = (now: boolean): LocalHubAction => ({
    label: now ? REMOVE_FROM_LOCAL_HUB : REGISTER_WITH_LOCAL_HUB,
    onSelect() {
      void (async () => {
        try {
          const answered = await send(options.door, { method: now ? "DELETE" : "POST" });
          const body = (await answered.json()) as { said?: string; registered?: boolean };
          options.say(body.said ?? `The local hub answered ${answered.status}.`, answered.ok ? "good" : "warn");
          options.changed(item(body.registered === true));
        } catch (error) {
          options.say(`The local hub could not be asked: ${error instanceof Error ? error.message : String(error)}`, "warn");
        }
      })();
    },
  });
  return item(registered);
}
