import type { Finding } from "../document/findings.js";
import type { GraviewDocument } from "../document/schema.js";
import type { HostManifest } from "./types.js";

/*
 * A DECLARATION ITS HOST MARKED AS ITS OWN (Graview HQ feature:f-host-backed-kinds).
 *
 * No document can say it is one. The mark is a value made in code, by
 * `systemDeclaration` (`./system.ts`), and known here by identity: a copy of
 * it, a value with its shape read from JSON, or one made by another copy of
 * this module is not one. What it covers and how a declaration is held to
 * its host's manifest is the mark's own judge, kept beside it here, so the
 * compile a page may fetch carries none of it: a page is never handed a mark.
 *
 * An app compiled under a mark that covers its document is remembered here
 * too, by identity: a store, a handler and the hub are handed a `KindHost`
 * only for such an app.
 */

/** A host's mark on the declarations it keeps kinds for: what its manifest promises, and the hashes of the declarations it covers. */
export interface SystemDeclaration {
  readonly manifest: HostManifest;
  readonly hashes: readonly string[];
  /** The one app it was made for, by the host's own id for it: the same text compiled for any other app is refused. */
  readonly app: string;
}

/** What a mark says of a declaration read under it: refused (not one it covers), or the findings its manifest and shape give. */
export type MarkJudgment = { readonly refused: readonly Finding[] } | { readonly findings: readonly Finding[] };

const JUDGES = new WeakMap<object, (raw: unknown, document: GraviewDocument, app: string | undefined) => MarkJudgment>();
const MARKED = new WeakSet<object>();

/** Keeps a mark `systemDeclaration` made, with how it judges a declaration. `systemDeclaration`'s alone. */
export function keepMark(mark: SystemDeclaration, judge: (raw: unknown, document: GraviewDocument, app: string | undefined) => MarkJudgment): void {
  JUDGES.set(mark, judge);
}

/** Whether a value is a mark `systemDeclaration` made: by identity, never by its shape. */
export function isSystemDeclaration(value: unknown): value is SystemDeclaration {
  return value !== null && typeof value === "object" && JUDGES.has(value);
}

/** A declaration judged under a mark: `raw` as it came, `document` as it was read, `app` the app it is compiled for. Undefined for what is not a mark. */
export function judgedUnder(mark: unknown, raw: unknown, document: GraviewDocument, app: string | undefined): MarkJudgment | undefined {
  return mark !== null && typeof mark === "object" ? JUDGES.get(mark)?.(raw, document, app) : undefined;
}

/** Every place a declaration says `host` or `by`, as paths: empty for an app that keeps all its records itself. */
export function hostKeysOf(document: Pick<GraviewDocument, "kinds" | "acts">): readonly string[] {
  const paths: string[] = [];
  for (const [kind, spec] of Object.entries(document.kinds ?? {})) if ((spec as { host?: unknown }).host !== undefined) paths.push(`kinds.${kind}.host`);
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    if ((act as { host?: unknown }).host !== undefined) paths.push(`acts.${name}.host`);
    if ((act as { by?: unknown }).by !== undefined) paths.push(`acts.${name}.by`);
  }
  return paths;
}

/** Remembers an app as compiled under its host's mark. The compile's alone. */
export function markCompiled(app: object): void {
  MARKED.add(app);
}

/** Whether an app was compiled here from a declaration its host marked as its own: only such an app is handed a `KindHost`. */
export function compiledAsItsHostsOwn(app: unknown): boolean {
  return app !== null && typeof app === "object" && MARKED.has(app);
}
