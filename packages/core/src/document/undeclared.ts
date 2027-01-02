/*
 * WHAT A DOCUMENT IS TOLD OF A NAME NOTHING DECLARES, said once for the checks
 * that say it. Apart from `findings.ts`, which every page loads first, so a
 * page that never checks a document carries none of it.
 */

/** What a document is told of a kind it names and does not declare. */
export const undeclaredKind = (kind: string): string => `"${kind}" is not a kind this document declares`;

/** What a document is told of a relation it names that no kind declares. */
export const undeclaredRelation = (edge: string): string => `"${edge}" is not a relation any kind declares`;
