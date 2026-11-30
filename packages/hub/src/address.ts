import { addressPart, formatAppAddress, normalizeAppAddress, parseAppAddress } from "@graview/core/app-address";

/*
 * AN APP'S ADDRESS, `@<space>/<app>` (FR-243), as the hub keys it: core's
 * grammar (`@graview/core/app-address`), written as the string the registry,
 * the paths and the universe's answers carry.
 */

/** An app's address, as it declares it. */
export type AppAddress = `@${string}/${string}`;

/** The space and the app an address names, or null for anything else. */
export function parseAddress(said: unknown): { readonly space: string; readonly app: string; readonly address: AppAddress } | null {
  const parsed = parseAppAddress(said);
  return parsed ? { space: parsed.space, app: parsed.app, address: formatAppAddress(parsed) as AppAddress } : null;
}

export function formatAddress(space: string, app: string): AppAddress {
  return formatAppAddress({ space, app }) as AppAddress;
}

/** Words made into one part of an address: `My Pricing Tool` → `my-pricing-tool`. Empty when nothing is left. */
export const slugOf = (words: string): string => addressPart(words);

/** The address something that is not one was most likely meant to be, when it can be told. */
export const suggestedAddress = (said: unknown): string | undefined => (typeof said === "string" ? normalizeAppAddress(said) : undefined);

/**
 * The address a declaration says: `address` on an app in code or on a
 * document. Undefined when it says none; a value that is no address is said
 * back in the refusal that `add` gives.
 */
export function declaredAddressOf(declaration: { readonly address?: unknown } | Record<string, unknown>): unknown {
  return declaration.address;
}
