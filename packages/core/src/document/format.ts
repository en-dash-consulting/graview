/*
 * WHICH FORMAT A DOCUMENT IS WRITTEN IN: its name and the version this
 * build writes. Apart from the shape (schema.ts) so the upgrade, which a
 * page runs on what it reads, carries no schema.
 */

export const FORMAT = "graview-document";
/** Format 2 (0.3.0) says an app's views as one list, `views.items` (`upgrade-to-2.ts`). */
export const FORMAT_VERSION = 2;
