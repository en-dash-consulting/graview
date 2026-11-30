import { join } from "node:path";
import { graviewHome, hubLockFile } from "@graview/ship";

/** The port the hub listens on unless told: outside the dev servers' 5190–5289 and the harnesses' 6000–8999. */
export const HUB_PORT = 4977;

/**
 * THE HUB'S HOME: `~/.graview`, or the folder `GRAVIEW_HOME` names. A test
 * that reached the real one would write a person's registry, so under
 * vitest the hub refuses to start without `GRAVIEW_HOME`.
 */
export function hubHome(): string {
  if (process.env["VITEST"] !== undefined && !process.env["GRAVIEW_HOME"]) {
    throw new Error("A test reached the real home folder: set GRAVIEW_HOME to a temporary folder first.");
  }
  return graviewHome();
}

/** The files the hub keeps in its home. */
export function hubFiles(home: string = hubHome()) {
  return {
    home,
    registry: join(home, "hub.json"),
    lock: hubLockFile(home),
    log: join(home, "hub", "hub.log"),
  } as const;
}
