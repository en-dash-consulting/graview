import { isImage, safeFileHref, type AnySchema, type Principal, type Store } from "@graview/core";
import { storedFilesOf } from "./marks.js";
import type { GuestViewInput } from "./session.js";

/*
 * THE STILL A FRAME VIEW NAMES FOR WHERE ITS 3D IS NOT DRAWN (Graview HQ
 * feature:f-frame-view-poster-for-pictures): a manifest's `poster`, an
 * image field of the record a view of one is drawn over, or a picture the
 * app itself holds (`/graview/assets/<sha256>.png`). Read as the viewer:
 * a field they may not see names no still, and the record's picture is
 * the first image it holds.
 */

/** A picture the app holds, by its content address: what a poster names that is no field. */
export const APP_IMAGE = /^\/graview\/assets\/[A-Za-z0-9_-]{1,128}\.(?:png|jpe?g|webp|gif|avif|svg)$/i;

export interface PosterOptions {
  readonly store: Pick<Store<AnySchema>, "seenBy">;
  readonly principal: Principal;
  readonly input?: GuestViewInput | undefined;
  /** Where a record's file is served (`MountGuestViewOptions.file`); its own path by default. */
  readonly file?: ((href: string) => string | undefined) | undefined;
  /** Where a file the app holds is served (`MountGuestViewOptions.asset`); its own path by default. */
  readonly asset?: ((path: string) => string | undefined) | undefined;
}

/** Where the poster a view names is served, as the viewer reads it; undefined where it names none they may see. */
export function posterAddress(poster: string | undefined, options: PosterOptions): string | undefined {
  if (typeof poster !== "string" || poster === "") return undefined;
  /* A host that says where its files are served and answers nothing for one serves it nowhere: no still. */
  if (APP_IMAGE.test(poster)) return options.asset ? options.asset(poster) : poster;
  /* Only the record the frame is drawn over, read as the viewer: the frame is handed that field already, so whether a still is drawn tells it nothing new. Narrow what a frame is handed of its records and narrow this with it. */
  const id = options.input?.node?.id;
  if (id === undefined) return undefined;
  const record = options.store.seenBy(options.principal).graph.getNode(id) as unknown as Readonly<Record<string, unknown>> | undefined;
  if (!record || !Object.hasOwn(record, poster)) return undefined;
  const picture = storedFilesOf(record[poster]).find((one) => isImage(one) && safeFileHref(one.href));
  if (!picture) return undefined;
  return options.file ? options.file(picture.href) : picture.href;
}
