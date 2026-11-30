/*
 * `@graview/core/app-address` — AN APP'S ADDRESS, AS IT DECLARES ONE
 * (FR-243, Graview HQ feature:f-app-declares-its-address).
 *
 *   defineApp({ name: "Pricing", address: "@neumo/pricing", … })
 *   { "name": "Pricing", "address": "@neumo/pricing", "kinds": { … } }
 *
 * `@<space>/<app>`, each part lower-case letters, digits and dashes, one to
 * forty characters, starting and ending with a letter or a digit. One
 * namespace: a local `@neumo/pricing` is the same address as a hosted
 * workspace `neumo`'s app `pricing`.
 *
 * WHAT AN APP DECLARES IS A CLAIM, and the host decides. A host that serves
 * one person's checkouts (the local hub) takes the claim; a host of many
 * people's apps (Graview Cloud) gives each app the address it has there, so
 * a document can never take another workspace's address by declaring it.
 * Nothing in core routes by a declared address. These helpers only read,
 * write and tidy one, the same for every host. Nothing here is zod or Node,
 * so a hub's runtime and a page may import it alone.
 */

/** One part of an address: a space or an app. */
export const ADDRESS_PART = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** An address an app may declare: `@<space>/<app>`. */
export const DECLARED_ADDRESS = /^@([a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)\/([a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)$/;

/** The longest one part may be. */
export const ADDRESS_PART_MOST = 40;

/**
 * AN APP'S ADDRESS, READ. Today the one kind is `declared`, the
 * `@<space>/<app>` an app claims in its own files. The `kind` is there so a
 * host's own stable alias for an app (one that never moves, like Cloud's
 * `@app_…`) can join this type as a kind of its own without changing what a
 * declared address reads as.
 */
export type AppAddress = DeclaredAppAddress;

/** `@<space>/<app>`, as an app claims it. */
export interface DeclaredAppAddress {
  readonly kind: "declared";
  readonly space: string;
  readonly app: string;
}

/** The address a value declares, read; undefined when it is not `@<space>/<app>`. */
export function parseAppAddress(value: unknown): AppAddress | undefined {
  if (typeof value !== "string") return undefined;
  const match = DECLARED_ADDRESS.exec(value);
  return match ? { kind: "declared", space: match[1]!, app: match[2]! } : undefined;
}

/** Whether a value is an address an app may declare. */
export const isDeclaredAddress = (value: unknown): value is string => parseAppAddress(value) !== undefined;

/** An address written: `@neumo/pricing`. */
export const formatAppAddress = (address: Pick<DeclaredAppAddress, "space" | "app">): string => `@${address.space}/${address.app}`;

/**
 * Words as one part of an address: lower case, accents dropped, anything
 * else between letters and digits a single dash, at most forty characters.
 * `"Pricing Tool"` is `pricing-tool`; empty when nothing is left.
 */
export function addressPart(words: string): string {
  return words
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, ADDRESS_PART_MOST)
    .replace(/-+$/, "");
}

/**
 * The address something was most likely meant to be: `@Neumo/Pricing Tool`
 * is `@neumo/pricing-tool`, and `neumo/pricing` is `@neumo/pricing`. Undefined
 * when it does not have a space and an app to tidy, as in `pricing` or `@/x`.
 * An address that is already one comes back unchanged.
 */
export function normalizeAppAddress(value: string): string | undefined {
  const parts = value.trim().replace(/^@/, "").split("/");
  if (parts.length !== 2) return undefined;
  const [space, app] = parts.map((part) => addressPart(part)) as [string, string];
  return space && app ? formatAppAddress({ space, app }) : undefined;
}
