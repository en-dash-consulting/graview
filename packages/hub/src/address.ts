/*
 * AN APP'S ADDRESS, `@<space>/<app>` (FR-243), as the hub reads it.
 *
 * TODO(build/an-app-declares-its-address): core gains the address on
 * `GraviewApp` and the document, with its parse and format helpers. Once
 * that lands, read `app.address` through core's helpers and delete this
 * file's grammar; until then the hub reads the same grammar here, untyped.
 */

/** An app's address, as it declares it. */
export type AppAddress = `@${string}/${string}`;

/** One part of an address: lower-case letters, digits and dashes, at most 40, starting and ending with a letter or digit. */
const PART = "[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?";
const ADDRESS = new RegExp(`^@(${PART})/(${PART})$`);

/** The space and the app an address names, or null for anything else. */
export function parseAddress(said: unknown): { readonly space: string; readonly app: string; readonly address: AppAddress } | null {
  if (typeof said !== "string") return null;
  const match = ADDRESS.exec(said);
  if (!match) return null;
  return { space: match[1]!, app: match[2]!, address: said as AppAddress };
}

export function formatAddress(space: string, app: string): AppAddress {
  return `@${space}/${app}`;
}

/** Words made into one part of an address: `My Pricing Tool` → `my-pricing-tool`. Empty when nothing is left. */
export function slugOf(words: string): string {
  return words
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/**
 * The address a declaration says, untyped: `address` on an app in code or
 * on a document. Undefined when it says none; a string that is no address
 * is said back in the refusal that `add` gives.
 */
export function declaredAddressOf(declaration: unknown): unknown {
  return typeof declaration === "object" && declaration !== null ? (declaration as { address?: unknown }).address : undefined;
}
