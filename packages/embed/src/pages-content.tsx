import type { AnySchema, Brand, PresenceChannel, Scheme, Store } from "@graview/core";
import { basePathOf } from "@graview/core";
import { PagesAppWithoutAi, type PagesSteering } from "@graview/pages";
import type { ReactViewRegistry } from "@graview/react/provider";
import { viewsCss } from "@graview/primitives/pages";
import { useMemo, useState } from "react";
import type { FrameOptions } from "./frame.js";

/**
 * The routed face in the frame. The page scrolls inside the embed's box,
 * unless the embed is sized from its content: then the page is as tall as
 * it is, and the height the host is told is the whole of it. On the one
 * face (unless `sceneUnderPages: false`) the window scrolls it where the
 * host's page is the app (`routing: "address"` or `"hash"`); in a box, the one face's
 * own page scrolls itself inside the box (`inBox`).
 */
export function PagesContent<S extends AnySchema>({
  store,
  auto,
  brand,
  views,
  presence,
  steering,
  overview,
  scope,
  scheme,
  titleLevel = 2,
  quickAsk,
  onBarSlot,
  props,
}: {
  readonly store: Store<S>;
  /** The registry the scene draws from, so the pages draw the same pictures (FR-35). */
  readonly views: ReactViewRegistry<S>;
  readonly presence: PresenceChannel | undefined;
  readonly auto: boolean;
  readonly brand: Brand | undefined;
  /** The bar above: where the face is, said as it moves, and the bar's presses taken (FR-131). */
  readonly steering?: PagesSteering | undefined;
  /** The way to the overview from a page, when the embed draws the scene (FR-132); handed no stop, from above (FR-235). */
  readonly overview?: ((stop?: string) => void) | undefined;
  /** The embed's scope, for the views' own sheet (FR-131). */
  readonly scope: string;
  /** The scheme the frame draws in: the Scene's rules the one face's city is drawn with are this scheme's. */
  readonly scheme: Scheme;
  /** The level a page's own title is said at: one below the app's name on the bar (FR-131). */
  readonly titleLevel?: 2 | 3 | 4 | 5 | 6;
  /** The quick ask, as the app set it for the scene too. */
  readonly quickAsk?: boolean | undefined;
  /** Handed the one face's bar slot, for the frame's bar to stand in (FR-239). */
  readonly onBarSlot?: ((slot: HTMLElement | null) => void) | undefined;
  readonly props: FrameOptions<S>;
}) {
  const css = useMemo(() => viewsCss({ scope: `.${scope}` }), [scope]);
  // The one face reads its page in the window's flow, the window scrolling it, where the host's page is the app: the box scrolls nothing of its own (FR-239).
  const oneFace = props.sceneUnderPages !== false;
  // Elsewhere it is held to the embed's box (`PageContext.inBox`): its layers are the box's, and what is drawn before them scrolls in the box.
  const againstWindow = props.routing === "address" || props.routing === "hash";
  const inBox = oneFace && !againstWindow;
  /*
   * THE PAGE A FACE DRAWN AGAIN OPENS ON, UNDER HASH ROUTING (Graview HQ
   * feature:f-embed-hash-routing): the router reads the fragment as it
   * mounts, so a page asked for while another face was drawn (a record
   * opened from the scene) is pushed there first, as a step Back undoes.
   */
  useState(() => {
    if (props.routing !== "hash" || props.path === undefined || typeof window === "undefined") return;
    if (window.location.hash.slice(1) !== props.path) window.history.pushState(null, "", `${window.location.pathname}${window.location.search}#${props.path}`);
  });
  /*
   * THE SCENE'S RULES UNDER THE ONE FACE. The frame's sheet is
   * `themeBaseCss`, which has none of the Scene's, and the city under the
   * page is the Scene's own: its part writes them, for this scheme and
   * scope, as it is fetched (`sceneRules`), so it draws as under `PagesApp`
   * and its `themeCss` — a ribbon's band unfilled, not a black polygon.
   */
  const sceneRules = useMemo(() => ({ scheme, scope: `.${scope}` }), [scheme, scope]);
  return (
    <div data-embed-content="" style={(auto || oneFace) && !inBox ? { flex: "0 0 auto", background: "var(--graview-ground)" } : { flex: "1 1 auto", minHeight: 0, overflow: "auto", background: "var(--graview-ground)" }}>
      <style>{css}</style>
      <div data-embed-measure="" style={{ display: "flow-root" }}>
        <PagesAppWithoutAi<S>
          /*
           * THE SAME PICTURES ON THE ROUTED FACE (FR-35): the registry the
           * scene draws from, so a view registered here is the gallery's
           * card, the list's row and the record's page too.
           */
          context={{
            store,
            embedded: true,
            /* The bar above says the app, its places, Find and the standing: the face does not say them again (FR-131). */
            ...(props.bar !== false ? { barAbove: true } : {}),
            ...(overview && !oneFace ? { overview } : {}),
            /* Pages and the Scene as one face (FR-239): the city under the page, the frame's bar in its slot. */
            ...(oneFace ? { sceneUnderPages: true, sceneRules, inBox, ...(onBarSlot ? { onBarSlot } : {}), ...(props.panel !== undefined ? { panel: props.panel } : {}) } : { sceneUnderPages: false }),
            titleLevel,
            views,
            settings: props.app.settings ?? [],
            /* The app itself: its jobs open the home (f-design-composer), and the provider under the pages describes its places. */
            app: props.app,
            ...(presence ? { presence } : {}),
            ...(brand ? { brand } : {}),
            ...(props.locale ? { locale: props.locale } : {}),
            ...(props.timeZone ? { timeZone: props.timeZone } : {}),
            ...(props.principal ? { principal: props.principal } : {}),
            ...(props.seats ? { seats: props.seats } : {}),
            ...(props.people ? { people: props.people } : {}),
            /* Where "Notify me" is kept: the host's store, on this face as on the scene. */
            ...(props.subscriptions ? { subscriptions: props.subscriptions } : {}),
            /* Chat with the host's staff, its panel this face's (Graview HQ feature:f-support-chat). */
            ...(props.support ? { support: props.support } : {}),
            /* The host's "Report this app" at a site's visitor's foot (Graview HQ feature:f-report-this-app-hook). */
            ...(props.reportLink ? { reportLink: props.reportLink } : {}),
            /* The host's guess at what words in Talk are (Graview HQ feature:f-talk-host-intent-guesser). */
            ...(props.intentGuesser ? { intentGuesser: props.intentGuesser } : {}),
            /* The host's own actions on a request to the owners, for the owners and its own seat (Graview HQ feature:f-talk-host-request-actions). */
            ...(props.requestActions ? { requestActions: props.requestActions } : {}),
            /* Where "Not now" is kept, and what was done while the reader was away: the host's, on this face as on the scene. */
            dismissals: props.dismissals,
            whileAway: props.whileAway,
            /* What a visitor could gain (FR-183): the host's way in, on this face as on the scene. */
            ...(props.signIn ? { signIn: props.signIn } : {}),
            /* Who reads a room beyond the members (Graview HQ feature:f-chat-rooms): the host's word, on this face. */
            ...(props.linkSeat !== undefined ? { linkSeat: props.linkSeat } : {}),
            /* The quick ask as the app set it, on this face as on the scene. */
            ...(quickAsk !== undefined ? { quickAsk } : {}),
          }}
          {...(props.pages ? { registry: props.pages } : {})}
          /* The site the host serves, or none (Graview HQ feature:f-embed-mount-takes-site); unsaid, the declaration's. */
          {...(props.site !== undefined ? { site: props.site } : {})}
          {...(steering ? { steering } : {})}
          /*
           * WHO OWNS THE ADDRESS (FR-106): somebody else's page keeps the face
           * in memory; a host whose page is the app hands it the address bar,
           * and the face is mounted at its base path — or only the fragment,
           * where the page answers one address.
           */
          {...(props.routing === "address"
            ? basePathOf(props.basePath) === "" ? {} : { basename: basePathOf(props.basePath) }
            : props.routing === "hash"
              ? { hash: true } /* The route in the fragment (Graview HQ feature:f-embed-hash-routing). */
              : { initialPath: props.path ?? "/" })}
          {...(props.path !== undefined ? { path: props.path } : {})}
          /*
           * WHERE A VIEW'S LINK GOES ON THE HOST'S PAGE: the host's address
           * for it where it says one. Under memory routing the face's own
           * path is no page of the host's, so with none said a link carries
           * no address; under address and hash routing it is the face's own.
           */
          {...(props.hrefOf ? { hrefOf: props.hrefOf } : againstWindow ? {} : { hrefOf: false as const })}
          {...(props.onNavigate ? { onNavigate: props.onNavigate } : {})}
        />
      </div>
    </div>
  );
}
