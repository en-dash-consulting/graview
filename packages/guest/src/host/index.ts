/*
 * A frame guest's host without React — mountGuestView, createGuestHost and
 * the theme it reads — is `@graview/guest/host/frame`, not here (FR-179): a
 * page that registers a `guestView` carries none of it up front, and the
 * view fetches it as it is first drawn, with the face that draws it.
 */
export type { GuestFrame, MountGuestViewOptions } from "./frame.js";
export type { GuestHost, GuestHostOptions, GuestLimiter, GuestLimits, GuestReads, GuestStats, GuestViewInput } from "./session.js";
export type { GuestPictureLimits, GuestPictures, PictureLeftOut, PictureServedAt } from "./pictures.js";
/*
 * The width a view draws its pictures at and what that is in device pixels
 * (`pictureWidthOf`, `pictureNeedOf`: what a host that serves copies,
 * `HostFiles.picture`, is asked for) are on `@graview/guest/host/views`, so
 * a page carries neither up front.
 */
export type { PicturesOverBudget } from "./pictures-over-budget.js";
export type { GuestBrand } from "./theme.js";
/*
 * A worker guest's host — mountGuestWorker and the kit's renderer — is
 * `@graview/guest/host/worker`, not here: a page that draws only frames
 * loads none of it, and `guestView({ worker })` fetches it when it draws one.
 */
export type { GuestWorker, GuestWorkerFailure, GuestWorkerSource, MountGuestWorkerOptions } from "./worker.js";
export type { KitLinks, KitRefusal, KitRefusalReason, KitRenderer, KitRendererOptions } from "./kit.js";
export type { GuestKitElement, Kit, KitComponent, KitEvent, KitProperty, KitPropertyType, KitTone } from "../kit.js";
export { guestView, registerFrameView } from "./react.js";
export type { FrameViewDefinition, GuestViewOptions } from "./react.js";
/* A frame view's manifest: judged by `checkFrameView` on `@graview/guest/host/manifest`. */
export type { FrameViewManifest } from "./manifest.js";
/*
 * A worker view as a place (FR-91–FR-96) — registering one, and judging
 * what it may be handed, ask and run — is `@graview/guest/host/views`, so a
 * page that draws only frames carries none of it.
 */
export type { GuestDeck, GuestFile, GuestFont, GuestLinked, GuestPlace, GuestProps, GuestReel, GuestStep, GuestTheme, GuestUnseen } from "../protocol.js";
/*
 * What a view's host says went wrong, by a code that stays when the words
 * change (HQ f-view-problem-codes): the types here, the list itself
 * (`VIEW_PROBLEM_CODES`) on `/host/frame`, `/host/worker` and `/host/views`,
 * so a page carries none of it up front.
 */
export type { ViewProblem, ViewProblemCode, ViewProblemSaid } from "./problems.js";
