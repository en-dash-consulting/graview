#!/usr/bin/env node
/*
 * THE HUB'S OWN PROCESS, as `graview hub start` spawns it, detached:
 * `node daemon.js --port <n> [--preview <dir>] [--graverse <dir>]`, its output in
 * `~/.graview/hub/hub.log`. It stops on SIGTERM (what `graview hub stop`
 * sends), letting go of every store it opened and of its lock.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startHub, type HubPreview } from "./server.js";
import { HUB_PORT } from "./home.js";

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const at = argv.indexOf(name);
  return at === -1 ? undefined : argv[at + 1];
};
const page = flag("--preview");
const stamp = () => new Date().toISOString();
const say = (line: string) => process.stdout.write(`${stamp()} ${line}\n`);

let preview: HubPreview | undefined;
if (page) {
  try {
    // The opening screen's renderer rides beside the page, as graview preview finds it.
    const { splashHtml, splashPage } = (await import(pathToFileURL(join(page, "splash.js")).href)) as { splashHtml?: HubPreview["splash"]; splashPage?: HubPreview["splashPage"] };
    preview = { page, ...(splashHtml ? { splash: splashHtml } : {}), ...(splashPage ? { splashPage } : {}) };
  } catch {
    preview = { page };
  }
}

const graverse = flag("--graverse");
const started = await startHub({ port: Number(flag("--port") ?? HUB_PORT), ...(preview ? { preview } : {}), ...(graverse ? { graverse } : {}), say }).catch((error: unknown) => {
  say(`could not start: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
if ("heldBy" in started) {
  say(`a hub already runs (pid ${started.heldBy.pid}${started.heldBy.url ? `, ${started.heldBy.url}` : ""}); this one stops.`);
  process.exit(0);
}
if (started.tookOverFrom) say(`took over the lock from pid ${started.tookOverFrom.pid}, which is no longer running`);
let stopping = false;
const stop = () => {
  if (stopping) process.exit(0);
  stopping = true;
  setTimeout(() => process.exit(0), 3000).unref();
  void started.close().then(() => {
    say("stopped");
    process.exit(0);
  });
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
process.on("SIGHUP", stop);
