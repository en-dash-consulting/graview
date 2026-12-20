/**
 * What a change came through, where its page says a view (`viaClaimed`):
 * kept in the log as the page's word, so history says which view. It is
 * believed for nothing else: no grant, sight or limit of the store's reads it.
 */
export const viewClaimed = (_peer: unknown, claimed: string | undefined): string | undefined => (claimed !== undefined && /^view:[a-z0-9][a-z0-9-]*$/.test(claimed) ? claimed : undefined);
