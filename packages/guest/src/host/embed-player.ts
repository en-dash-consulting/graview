import { EMBED_ORIGINS, EMBED_WORDS, embedAsks, embedHeard, embedKey, embedLink, embedPlays, embedSrc, embedTitle, namedEmbeds, type EmbedAsk, type EmbedHost, type NamedEmbed } from "./embeds.js";

/*
 * A VIDEO ON YOUTUBE OR VIMEO, PLAYED WHERE A VIEW PLACED IT (HQ
 * f-view-video-embeds). The host draws all of it, in the shadow root of the
 * view's `<graview-video>`: a poster and a play button, the player once the
 * person presses it, and a link to the provider's own page throughout.
 *
 * NOTHING IS ASKED OF THE PROVIDER BEFORE THE PRESS: the poster is the
 * host's own, or a picture the view was already allowed to draw (`poster`,
 * judged as any image of its is). The player is a frame whose address the
 * host built from a checked id (embeds.ts), sandboxed to its scripts and its
 * own storage — it opens no window and never moves this page; the link is
 * how a person goes to the provider — and told this page's origin alone,
 * which YouTube's player answers an error without.
 *
 * IT STOPS WHEN IT IS NO LONGER THERE TO SEE: taken off the page, hidden
 * with the place it was on, or another one played, it goes back to its
 * poster. A view's redraw is none of those: while the video it names is the
 * same, what is drawn in the element is kept.
 *
 * ON ITS OWN, IN TURN (HQ f-view-video-autoplay-playlist). `autoplay` asks
 * for the player at once, muted, where the browser allows it — never where
 * the person asked for less motion, nor in the Scene's card — and draws a
 * Pause and Play button of the host's beside the link, which the keyboard
 * reaches. Several videos named (`data-watch` or `data-video`, apart by
 * spaces) play in turn in the one frame, and from the first again with
 * `loop`. The host speaks each provider's own player API to the frame
 * (embeds.ts) to hear it end, pause and play, and tells the view `ended`
 * with which one it was. One whose owner lets it play on no other site is
 * passed over, or, the last, stands as its link.
 */

export interface EmbedPlayers {
  /** Draw (or keep) what the element names; why nothing was, as the rest of a sentence about it. */
  draw(element: Element, shadow: ShadowRoot): string | undefined;
  /** The element names no video on a provider any longer: what was drawn for one is let go. */
  forget(element: Element): void;
  /** Stop whatever plays. */
  dispose(): void;
}

export interface EmbedPlayerOptions {
  readonly embeds?: EmbedHost;
  /** The page's own policy refused the player, or the video's owner did: why, as the rest of a sentence about it. */
  readonly onRefused: (why: string) => void;
  /** A video the element plays ended: which of its list (from 0), and whether it was the last. */
  readonly onEnded?: (element: Element, ended: { readonly index: number; readonly last: boolean }) => void;
}

/** How the view asked for it to be played (HQ f-view-video-autoplay-playlist). */
interface EmbedPlayWay {
  readonly autoplay: boolean;
  readonly loop: boolean;
  readonly muted: boolean;
}

interface Drawn {
  readonly key: string;
  readonly says: (title: string, poster: string | null, embeds: readonly NamedEmbed[]) => void;
  /** Start it on its own, where it may: muted, the keyboard left where it was. */
  readonly start: () => void;
  /** The person asked for less motion: what started on its own is paused. */
  readonly calm: () => void;
  readonly stop: () => void;
}

const CSS = `
:host { display: block; min-width: 0; }
figure { margin: 0; display: grid; gap: 6px; color: var(--graview-ink, CanvasText); font-family: var(--graview-font-body, system-ui, sans-serif); line-height: 1.4; text-align: start; }
[data-frame] { position: relative; overflow: hidden; width: 100%; container-type: inline-size; border-radius: var(--graview-radius, 8px); background: #17191d; color: #fff; }
[data-frame] > * { position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box; border: 0; margin: 0; }
img { display: block; object-fit: cover; }
[data-words] { display: grid; place-content: center; padding: 16px; text-align: center; overflow-wrap: anywhere; }
[data-frame] button { display: grid; place-content: center; justify-items: center; gap: 10px; padding: 16px; background: rgb(0 0 0 / 0.6); color: #fff; font: inherit; font-weight: 600; text-align: center; cursor: pointer; border-radius: inherit; touch-action: manipulation; }
[data-frame] button > span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
[data-frame] button > svg { width: min(64px, 30cqw); height: auto; }
[data-frame] button:hover { background: rgb(0 0 0 / 0.55); }
:focus-visible { outline: 2px solid var(--graview-ring-color, Highlight); outline-offset: 2px; }
[data-frame] button:focus-visible { outline: 3px solid #fff; outline-offset: -6px; box-shadow: inset 0 0 0 3px #000; }
figcaption { font-size: 0.875rem; overflow-wrap: anywhere; }
figcaption > [data-graview-video-toggle] { display: inline-block; margin: 2px 12px 2px 0; min-height: 32px; padding: 4px 12px; border: 1px solid currentColor; border-radius: var(--graview-radius, 8px); background: none; color: inherit; font-weight: 600; }
a { color: var(--graview-accent, LinkText); display: inline-block; padding-block: 3px; }
[data-address] { display: none; }
@media print { iframe { opacity: 0; } svg, img ~ button, [data-graview-video-toggle] { display: none; } [data-frame] { background: none; color: inherit; outline: 1px solid; outline-offset: -1px; } [data-frame] button { background: none; color: inherit; } [data-address] { display: inline; } }
`;

/* A provider's video a person paused, which does not start on its own again. */
const pausedByPerson = new WeakSet<Element>();

/* One plays at a time, whichever view it is in: the last one's way back to its poster. A video started on its own, muted, is none of these: it neither stops another nor is stopped by one. */
let playing: (() => void) | undefined;

/* How long the host keeps asking a player to speak before it gives up on hearing it: its frame may load slowly, and says nothing to a page that asked too early. */
const LISTEN_TRIES = 20;
const LISTEN_EVERY_MS = 500;

export function createEmbedPlayers(window: Window & typeof globalThis, options: EmbedPlayerOptions): EmbedPlayers {
  const document = window.document;
  const drawn = new Map<Element, Drawn>();
  const part = <K extends keyof HTMLElementTagNameMap>(name: K, mark?: string): HTMLElementTagNameMap[K] => {
    const element = document.createElement(name);
    if (mark) element.setAttribute(mark, "");
    return element;
  };
  const lessMotion = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;
  const onMotionChange = () => {
    if (lessMotion?.matches) for (const one of drawn.values()) one.calm();
  };
  lessMotion?.addEventListener?.("change", onMotionChange);
  /* The page's own origin, which YouTube's player speaks its API to; none on a page that has none. */
  const origin = /^https?:$/.test(window.location?.protocol ?? "") ? window.location.origin : undefined;

  const make = (element: Element, shadow: ShadowRoot, first: readonly NamedEmbed[], offered: boolean, preview: boolean, way: EmbedPlayWay, key: string): Drawn => {
    let list = first;
    let at = 0;
    let embed = list[0]!;
    const provider = () => EMBED_WORDS[embed.provider];
    let title = "";
    shadow.replaceChildren();
    const style = part("style");
    style.textContent = CSS;
    const figure = part("figure");
    figure.setAttribute("role", "group");
    const frame = part("div", "data-frame");
    const image = part("img");
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    const words = part("div", "data-words");
    const button = part("button", "data-graview-embed-play");
    button.type = "button";
    button.innerHTML = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#000" fill-opacity=".72" stroke="#fff" stroke-width="2"/><path d="M26 20v24l20-12z" fill="#fff"/></svg>';
    const name = part("span");
    button.append(name);
    const caption = part("figcaption");
    /* A video that starts on its own is always one a person can stop: the host's own button, beside its link, which the keyboard reaches (WCAG 2.2.2). */
    const toggle = part("button", "data-graview-video-toggle");
    toggle.type = "button";
    const link = part("a");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    const address = part("span", "data-address");
    if (way.autoplay && offered && !preview) caption.append(toggle);
    caption.append(link, address);
    if (offered) figure.append(frame);
    figure.append(caption);
    shadow.append(style, figure);
    /* A press on the player is the player's: the card around it is not opened, and the view is told nothing. */
    const own = (event: Event) => {
      const pressed = (event as KeyboardEvent).key;
      if (event.type !== "keydown" || pressed === "Enter" || pressed === " ") event.stopPropagation();
    };
    for (const type of ["click", "dblclick", "keydown"]) figure.addEventListener(type, own);
    /* Once the page's policy refused it, the video is its link. */
    let refused = false;
    let end = () => {};
    /* The frame that plays, while one does; whether it plays, as its player last said or the person last asked. */
    let player: HTMLIFrameElement | undefined;
    let paused = true;
    /* Started on its own, muted (`autoplay`): not the person's, so less motion pauses it. */
    let auto = false;
    /* Passed over one after another, as unplayable: once every one has been, the list stands as its link. */
    let unplayable = 0;
    /* Each video put in the frame is a turn: its player is heard only once the frame has loaded it, so a word late from the one before moves nothing, and it ends, or is passed over, once. */
    let turn = 0;
    let loadedTurn = -1;
    let endedTurn = -1;
    let unplayableTurn = -1;
    /* Whether the player answers the API for this video: one that does not cannot be asked to pause, so Pause takes it back to its poster. */
    let speaking = false;

    const sayToggle = () => {
      toggle.textContent = paused ? "Play" : "Pause";
      toggle.setAttribute("aria-label", `${paused ? "Play" : "Pause"}: ${title}`);
    };

    const ask = (what: EmbedAsk) => {
      const into = player?.contentWindow;
      if (!into) return;
      for (const message of embedAsks(embed.provider, what)) {
        try {
          into.postMessage(message, EMBED_ORIGINS[embed.provider]);
        } catch {
          /* A frame between addresses takes nothing: it is asked again as it loads. */
        }
      }
    };

    const refuse = (because: "policy" | "owner") => {
      const had = shadow.activeElement !== null;
      refused = true;
      end();
      button.remove();
      toggle.remove();
      words.textContent = because === "policy" ? `${provider()} videos do not play on this page. The link below opens this one.` : `This ${provider()} video does not play on other sites. The link below opens it.`;
      words.style.background = "rgb(0 0 0 / 0.72)";
      words.setAttribute("role", "status");
      frame.append(words);
      if (had) link.focus({ preventScroll: true });
      options.onRefused(
        because === "policy"
          ? `names a ${provider()} video, and the page's policy allows no frame from ${EMBED_ORIGINS[embed.provider]} (frame-src): its link stands alone`
          : `names a ${provider()} video whose owner does not let it play on other sites: its link stands alone`,
      );
    };

    /* The link, the player's name and the frame's address follow the video that is on. */
    const sayVideo = () => {
      const href = embedLink(embed);
      link.setAttribute("href", href);
      const out = list.length > 1 ? `${title} (${at + 1} of ${list.length})` : title;
      link.textContent = offered ? `Watch on ${provider()} ↗` : `${out}: watch on ${provider()} ↗`;
      link.setAttribute("aria-label", `${offered ? `Watch on ${provider()}: ${out}` : `${out}: watch on ${provider()}`} (opens in a new tab)`);
      address.textContent = ` ${out}: ${href}`;
      if (player) player.title = `${out} (${provider()} player)`;
    };

    /* The next one in the frame already there: its address is the host's, made from a checked id, as the first's was. */
    const go = (index: number) => {
      at = index;
      embed = list[at]!;
      turn += 1;
      speaking = false;
      sayVideo();
      if (!player) return;
      /* The next one plays as it loads: so the button says. */
      paused = false;
      sayToggle();
      player.setAttribute("data-graview-embed", embed.provider);
      player.setAttribute("src", embedSrc(embed, { muted: auto || way.muted, ...(origin ? { origin } : {}) }));
    };

    const ended = () => {
      if (endedTurn === turn) return;
      endedTurn = turn;
      const last = at === list.length - 1;
      unplayable = 0;
      options.onEnded?.(element, { index: at, last });
      if (!last) go(at + 1);
      /* One alone with `autoplay` loops, as a record's clip does. */
      else if (way.loop || (way.autoplay && list.length === 1)) go(0);
      else {
        paused = true;
        sayToggle();
      }
    };

    const unavailable = () => {
      if (unplayableTurn === turn) return;
      unplayableTurn = turn;
      unplayable += 1;
      const next = at < list.length - 1 ? at + 1 : way.loop ? 0 : undefined;
      if (next === undefined || unplayable >= list.length) return refuse("owner");
      options.onRefused(`names a ${provider()} video whose owner does not let it play on other sites: it is passed over`);
      go(next);
    };

    const play = (by: "person" | "auto") => {
      if (refused || player) {
        if (player) {
          paused = false;
          sayToggle();
          ask("play");
        }
        return;
      }
      auto = by === "auto";
      if (!auto) playing?.();
      const frameOf = part("iframe");
      player = frameOf;
      frameOf.setAttribute("data-graview-embed", embed.provider);
      frameOf.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frameOf.setAttribute("allow", "autoplay; encrypted-media; fullscreen; picture-in-picture");
      frameOf.setAttribute("allowfullscreen", "");
      frameOf.setAttribute("loading", "lazy");
      /* The page's origin and nothing more of it: YouTube's player plays for no page that says none. */
      frameOf.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      frameOf.setAttribute("src", embedSrc(embed, { muted: auto || way.muted, ...(origin ? { origin } : {}) }));
      sayVideo();
      paused = false;
      sayToggle();
      /* Where the page's own policy refuses the frame: the link and why, never an empty box. */
      const violated = (event: SecurityPolicyViolationEvent) => {
        if (event.disposition !== "report" && /^(frame|child|default)-src/.test(event.effectiveDirective) && `${event.blockedURI}/`.startsWith(`${EMBED_ORIGINS[embed.provider]}/`)) refuse("policy");
      };
      /* What the player says, from its own frame and the provider's one origin alone. */
      const heard = (event: MessageEvent) => {
        if (!player || loadedTurn !== turn || player.contentWindow === null || event.source !== player.contentWindow || event.origin !== EMBED_ORIGINS[embed.provider]) return;
        const said = embedHeard(embed.provider, event.data);
        if (said === undefined) return;
        speaking = true;
        if (said === "ended") return ended();
        if (said === "unavailable") return unavailable();
        if (said === "playing" || said === "paused") {
          paused = said === "paused";
          sayToggle();
        }
      };
      /* Asked to speak as each video loads, and again for a while until it does. */
      let tries = 0;
      const listen = () => {
        loadedTurn = turn;
        speaking = false;
        tries = 0;
        ask("listen");
      };
      const asking = window.setInterval(() => {
        if (speaking || tries >= LISTEN_TRIES) return;
        tries += 1;
        ask("listen");
      }, LISTEN_EVERY_MS);
      frameOf.addEventListener("load", listen);
      /* Off the page, or hidden with the place it was on. */
      const gone = () => {
        if (!frameOf.isConnected || frameOf.getClientRects().length === 0 || frameOf.checkVisibility?.({ visibilityProperty: true }) === false) end();
      };
      /* Moved, or taken out and put back: its frame would start over where it stands, so it goes back to its poster at once. Watched in every root it stands in, only while it plays. */
      const moves = new window.MutationObserver((records) => {
        for (const record of records) for (const removed of record.removedNodes) for (let on: Node | null = element; on; on = on.parentNode ?? (on as Partial<ShadowRoot>).host ?? null) if (on === removed) return end();
      });
      for (let root: Node = element.getRootNode(); ; root = (root as ShadowRoot).host.getRootNode()) {
        moves.observe(root, { childList: true, subtree: true });
        if (!(root as Partial<ShadowRoot>).host) break;
      }
      /* Whether the keyboard is in the player, kept as the page moves it: a frame taken off the page takes it away unsaid. Started on its own, it never had it. */
      let keyboard = !auto;
      const keyboardMoved = () => (keyboard = shadow.activeElement === frameOf);
      document.addEventListener("focusin", keyboardMoved);
      /* A press on the page itself takes it out with no focus of its own to say so. */
      const pressedElsewhere = () => void (keyboard = false);
      document.addEventListener("pointerdown", pressedElsewhere, true);
      const watch = typeof window.ResizeObserver === "function" ? new window.ResizeObserver(gone) : undefined;
      const timer = window.setInterval(gone, 1_000);
      const stop = () => {
        if (playing === stop) playing = undefined;
        end = () => {};
        document.removeEventListener("securitypolicyviolation", violated);
        window.removeEventListener("message", heard);
        window.clearInterval(asking);
        watch?.disconnect();
        window.clearInterval(timer);
        moves.disconnect();
        document.removeEventListener("focusin", keyboardMoved);
        document.removeEventListener("pointerdown", pressedElsewhere, true);
        const nowhere = document.activeElement === null || document.activeElement === document.body;
        const had = shadow.activeElement === frameOf || (keyboard && nowhere);
        frameOf.remove();
        /* Heard by a frame view that judges whether a press was its own (frame-press.ts): what was pressed here is gone. */
        window.dispatchEvent(new window.Event("graview:frame-gone"));
        player = undefined;
        auto = false;
        speaking = false;
        paused = true;
        sayToggle();
        if (!refused) frame.append(button);
        if (had) button.focus({ preventScroll: true });
      };
      end = stop;
      if (!auto) playing = stop;
      document.addEventListener("securitypolicyviolation", violated);
      window.addEventListener("message", heard);
      frame.append(frameOf);
      if (!auto) frameOf.focus({ preventScroll: true });
      button.remove();
      watch?.observe(frameOf);
    };
    button.addEventListener("click", () => play("person"));
    /* Pause and Play: the provider's own player asked, through the host. A person's Play under less motion is theirs to make. */
    toggle.addEventListener("click", () => {
      if (!player) {
        pausedByPerson.delete(element);
        return play("person");
      }
      if (!paused) pausedByPerson.add(element);
      else pausedByPerson.delete(element);
      /* A player that does not answer cannot be asked to pause: it goes back to its poster, which stands still. */
      if (!paused && !speaking) return end();
      paused = !paused;
      sayToggle();
      ask(paused ? "pause" : "play");
    });
    if (offered && !preview) frame.append(button);

    return {
      key,
      stop: () => end(),
      start() {
        if (!way.autoplay || !offered || preview || refused || player || lessMotion?.matches === true || pausedByPerson.has(element)) return;
        /* Not where nobody sees it, and not a YouTube video on a page with no origin, whose player could not be heard or paused. */
        if (element.getClientRects().length === 0 || (list.some((one) => one.provider === "youtube") && !origin)) return;
        play("auto");
      },
      calm() {
        if (!player || !auto || paused) return;
        if (!speaking) return end();
        paused = true;
        sayToggle();
        ask("pause");
      },
      says(saidTitle, poster, saidEmbeds) {
        list = saidEmbeds;
        if (at >= list.length) at = 0;
        embed = list[at]!;
        title = saidTitle;
        const [wide, tall] = embed.shape.split(":");
        frame.style.aspectRatio = `${wide} / ${tall}`;
        /* A tall one is held to a height a person sees whole. */
        frame.style.maxWidth = embed.shape === "9:16" ? "min(100%, 45vh)" : "";
        figure.setAttribute("aria-label", title);
        button.setAttribute("aria-label", `Play: ${title}`);
        name.textContent = title;
        sayVideo();
        sayToggle();
        if (poster) {
          if (image.getAttribute("src") !== poster) image.setAttribute("src", poster);
          if (!image.isConnected) frame.prepend(image);
        } else image.remove();
        /* Pictured in the Scene with no picture of its own, it says its title on the host's plain ground. */
        if (preview && !refused) {
          words.textContent = title;
          if (poster) words.remove();
          else frame.append(words);
        }
      },
    };
  };

  const forget = (element: Element) => {
    drawn.get(element)?.stop();
    drawn.delete(element);
  };
  return {
    forget,
    draw(element, shadow) {
      const said = (name: string) => element.getAttribute(name);
      const named = namedEmbeds(said);
      /* What a view no longer draws is stopped and let go. */
      for (const one of [...drawn.keys()]) if (!one.isConnected) forget(one);
      if ("why" in named) {
        forget(element);
        shadow.replaceChildren();
        element.setAttribute("data-graview-player", "");
        return named.why;
      }
      const first = named.embeds[0]!;
      /* In the Scene's card a place is pictured, not used: the poster and the link, and no player on the plane. */
      const root = element.getRootNode() as Partial<ShadowRoot>;
      const preview = (root.host ?? element).closest("[data-graview-preview]") !== null;
      /* A list plays where every provider in it may. */
      const offered = named.embeds.every((one) => embedPlays(one.provider, options.embeds));
      const way: EmbedPlayWay = { autoplay: element.hasAttribute("autoplay"), loop: element.hasAttribute("loop"), muted: element.hasAttribute("muted") };
      const key = `${named.embeds.map(embedKey).join(" ")} ${offered} ${preview} ${way.autoplay} ${way.loop} ${way.muted}`;
      let held = drawn.get(element);
      let keyboardIn: ShadowRoot | undefined;
      if (held?.key !== key) {
        const had = shadow.activeElement !== null;
        held?.stop();
        held = make(element, shadow, named.embeds, offered, preview, way, key);
        drawn.set(element, held);
        /* Another video in its place keeps the keyboard there. */
        if (had) keyboardIn = shadow;
      }
      /* The room the region kept for it while its player was on its way is its own now (REGION_CSS). */
      element.setAttribute("data-graview-player", "");
      held!.says(embedTitle(said, first), said("poster") || null, named.embeds);
      held!.start();
      keyboardIn?.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
      return undefined;
    },
    dispose() {
      for (const one of drawn.values()) one.stop();
      drawn.clear();
      lessMotion?.removeEventListener?.("change", onMotionChange);
    },
  };
}
