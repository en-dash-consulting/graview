import type { GraviewApp } from "../app.js";
import type { AnySchema } from "../schema/schema.js";
import { actOnHost } from "./act.js";
import { hostLinkJudge } from "./links.js";
import { compiledAsItsHostsOwn } from "./mark.js";
import type { KindHost } from "./types.js";
import { HOST_DEADLINE_MS, HOST_REREAD_MS, hostIdsWrittenFor, pastTheCut, readHostWindow, touchPastTheCut, type BoundKind, type HostBinding, type HostDoor } from "./window.js";

/** What every binding reads and acts through: one door, the same functions `@graview/core/host` exports. */
const DOOR: HostDoor = { readWindow: readHostWindow, act: actOnHost, linkJudge: hostLinkJudge, idsWrittenFor: hostIdsWrittenFor, pastTheCut, touchPastTheCut };

/**
 * HAND A HOST TO AN APP — only one compiled under its host's mark
 * (`compileDocument(raw, { system, app })`). Any other app, however it says
 * `host`, is refused here, so a builder's declaration can never reach the
 * host's records. The binding carries what reads and acts through it run
 * (`HostDoor`): only a server handed a binding reaches them.
 */
export function bindKindHost(app: GraviewApp<AnySchema>, host: KindHost, options: { readonly name?: string } = {}): HostBinding {
  if (!compiledAsItsHostsOwn(app)) throw new TypeError("A host is handed only to the app compiled under its own mark for that app (systemDeclaration, @graview/core/host).");
  const kinds = new Map<string, BoundKind>();
  for (const definition of app.schema.definitions) {
    const collection = (definition as { readonly host?: string }).host;
    if (collection === undefined) continue;
    kinds.set(definition.kind, { collection, fields: new Set(Object.keys((definition.fields as { shape?: object }).shape ?? {})) });
  }
  const name = typeof options.name === "string" && options.name.trim().length > 0 ? options.name.trim() : "the host";
  const positive = (value: unknown, otherwise: number) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : otherwise);
  return { app, host, name, kinds, deadlineMs: positive(host.deadlineMs, HOST_DEADLINE_MS), rereadEveryMs: positive(host.rereadEveryMs, HOST_REREAD_MS), door: DOOR };
}
