/*
 * A VIDEO ON YOUTUBE OR VIMEO, NAMED BY A VIEW (HQ f-view-video-embeds):
 * what the view said, read down to a provider and a checked id, and the only
 * addresses made from them.
 *
 *   <graview-video data-provider="youtube" data-video="dQw4w9WgXcQ"></graview-video>
 *   <graview-video data-watch="https://vimeo.com/76979871"></graview-video>
 *   <graview-video autoplay muted loop data-watch="https://youtu.be/<id> https://vimeo.com/<id>"></graview-video>
 *
 * THE PROVIDERS ARE A CLOSED LIST, and nothing a view says reaches an
 * address but what is read here: an id of the provider's own alphabet and
 * length, an unlisted Vimeo video's key, a start in whole seconds. The rest
 * of a watch address is dropped, so the host builds each player's address
 * from its own words. Anything else is refused, with why.
 *
 * Pure, and carried by a headless run: no DOM, nothing of the framework's,
 * and no URL parser, which a headless isolate may not have.
 */

/** The providers a view may play a video from. */
export const EMBED_PROVIDERS = ["youtube", "vimeo"] as const;
export type EmbedProvider = (typeof EMBED_PROVIDERS)[number];

/** A provider as a person says it. */
export const EMBED_WORDS: Readonly<Record<EmbedProvider, string>> = { youtube: "YouTube", vimeo: "Vimeo" };
/** The one origin each provider's player is drawn from: what a host's `frame-src` lists. */
export const EMBED_ORIGINS: Readonly<Record<EmbedProvider, string>> = { youtube: "https://www.youtube-nocookie.com", vimeo: "https://player.vimeo.com" };

/** The shapes a player may have: its width by its height. */
export const EMBED_SHAPES = ["16:9", "4:3", "1:1", "9:16"] as const;
export type EmbedShape = (typeof EMBED_SHAPES)[number];

export interface NamedEmbed {
  readonly provider: EmbedProvider;
  readonly id: string;
  /** An unlisted Vimeo video's key, as its own address says it. */
  readonly hash?: string;
  /** Where it starts, in whole seconds. */
  readonly start?: number;
  readonly shape: EmbedShape;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
/* Words of YouTube's own that stand where an id does, and are no video. */
const NOT_A_VIDEO = new Set(["videoseries", "live_stream"]);
const VIMEO_ID = /^[1-9][0-9]{0,11}$/;
const VIMEO_HASH = /^[0-9a-f]{6,20}$/;
/** The latest a video may be started, in seconds: a day. */
const LATEST = 86_400;

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com"]);

/** A start as a person or an address says one — `90`, `90s`, `1m30s`, `1h2m3s` — in whole seconds; undefined where it says none. */
export function startOf(said: string | null | undefined): number | undefined {
  if (typeof said !== "string" || said === "" || said.length > 12) return undefined;
  const plain = /^([0-9]{1,6})s?$/.exec(said);
  const parts = plain ? undefined : /^(?:([0-9]{1,2})h)?(?:([0-9]{1,4})m)?(?:([0-9]{1,6})s)?$/.exec(said);
  if (!plain && !parts) return undefined;
  const seconds = plain ? Number(plain[1]) : Number(parts![1] ?? 0) * 3600 + Number(parts![2] ?? 0) * 60 + Number(parts![3] ?? 0);
  return seconds <= LATEST ? seconds : undefined;
}

type Read = Omit<NamedEmbed, "shape"> & { readonly tall?: boolean };

/** One value of a query or a fragment, where it is said exactly once. */
function once(pairs: string, name: string): string | undefined {
  const found = pairs.split("&").flatMap((pair) => (pair.startsWith(`${name}=`) ? [pair.slice(name.length + 1)] : []));
  return found.length === 1 ? found[0] : undefined;
}

/* Plain printable ASCII with no user, port or backslash, and nothing encoded in its path: an address of the providers' own writing, with nothing in it to be read two ways. */
const ADDRESS = /^https?:\/\/([a-z.-]{1,40})(\/[A-Za-z0-9_\-/]{0,120})?(?:\?([A-Za-z0-9_\-.=&~+%:/,]{0,300}))?(?:#([A-Za-z0-9_\-.=&]{0,60}))?$/;

/** The video a watch address names, or undefined where it names none on the list. */
function readAddress(address: string): Read | undefined {
  if (address.length > 500) return undefined;
  const split = ADDRESS.exec(address);
  if (!split) return undefined;
  const host = split[1]!;
  const path = (split[2] ?? "/").replace(/(.)\/$/, "$1");
  const query = split[3] ?? "";
  const fragment = split[4] ?? "";
  const asked = startOf(once(query, "t") ?? once(query, "start") ?? once(fragment, "t"));
  const start = asked ? { start: asked } : {};
  if (host === "youtu.be" || YOUTUBE_HOSTS.has(host)) {
    const short = /^\/([A-Za-z0-9_-]+)$/.exec(path);
    const held = /^\/(embed|shorts|live|v)\/([A-Za-z0-9_-]+)$/.exec(path);
    const id = host === "youtu.be" ? short?.[1] : path === "/watch" ? once(query, "v") : held?.[2];
    if (id === undefined || !YOUTUBE_ID.test(id) || NOT_A_VIDEO.has(id)) return undefined;
    return { provider: "youtube", id, ...start, ...(host !== "youtu.be" && held?.[1] === "shorts" ? { tall: true } : {}) };
  }
  if (VIMEO_HOSTS.has(host) || host === "player.vimeo.com") {
    const held = host === "player.vimeo.com" ? /^\/video\/([0-9]+)$/.exec(path) : /^\/(?:channels\/[A-Za-z0-9_-]+\/)?([0-9]+)(?:\/([0-9a-f]+))?$/.exec(path);
    const id = held?.[1];
    if (id === undefined || !VIMEO_ID.test(id)) return undefined;
    const hash = held?.[2] ?? once(query, "h");
    if (hash !== undefined && !VIMEO_HASH.test(hash)) return undefined;
    return { provider: "vimeo", id, ...(hash ? { hash } : {}), ...start };
  }
  return undefined;
}

/** What an element says, by attribute: `element.getAttribute`. */
export type SaidBy = (name: string) => string | null;

/** Whether a `<graview-video>` names a video on a provider, rather than a record's or the app's own. */
export const namesEmbed = (said: SaidBy): boolean => said("data-provider") !== null || said("data-video") !== null || said("data-watch") !== null;

const shown = (value: string) => JSON.stringify(value.length > 80 ? `${value.slice(0, 79)}…` : value);
const LIST = 'YouTube (data-provider="youtube") and Vimeo (data-provider="vimeo")';

/** The most videos one `<graview-video>` plays in turn (HQ f-view-video-autoplay-playlist). */
export const EMBED_LIST_MOST = 50;

/** Several said in one attribute, apart by spaces: a list played in turn. */
const listed = (value: string): string[] => value.trim().split(/\s+/).filter(Boolean);

/**
 * The videos a `<graview-video>` names on a provider — one, or several
 * played in turn (HQ f-view-video-autoplay-playlist): `data-watch` holds
 * watch addresses apart by spaces, of either provider; `data-video` ids of
 * the one `data-provider` — or why it names none, as the rest of a sentence
 * about it ("it …"). One that is no video refuses the whole list.
 */
export function namedEmbeds(said: SaidBy): { readonly embeds: readonly NamedEmbed[] } | { readonly why: string } {
  const provider = said("data-provider");
  const video = said("data-video");
  const watch = said("data-watch");
  const reads: Read[] = [];
  if (watch !== null) {
    if (provider !== null || video !== null) return { why: "names a video twice: by its watch address (data-watch), or by its provider and id (data-provider, data-video), and not both" };
    const addresses = listed(watch);
    if (addresses.length > EMBED_LIST_MOST) return { why: `names ${addresses.length} videos: one plays at most ${EMBED_LIST_MOST} in turn` };
    for (const address of addresses.length > 0 ? addresses : [""]) {
      const read = readAddress(address);
      if (!read) return { why: `names the address ${shown(address || watch)}, which is no watch address of a provider a view plays: ${LIST}, as https://www.youtube.com/watch?v=<id>, https://youtu.be/<id> or https://vimeo.com/<id>` };
      reads.push(read);
    }
  } else {
    if (provider === null) return { why: `names the video ${shown(video ?? "")} and no provider: a view plays from ${LIST}` };
    if (!(EMBED_PROVIDERS as readonly string[]).includes(provider)) return { why: `names the provider ${shown(provider)}, which is none a view plays from: ${LIST}` };
    const ids = listed(video ?? "");
    if (ids.length > EMBED_LIST_MOST) return { why: `names ${ids.length} videos: one plays at most ${EMBED_LIST_MOST} in turn` };
    for (const id of ids.length > 0 ? ids : [""]) {
      if (provider === "youtube") {
        if (!YOUTUBE_ID.test(id) || NOT_A_VIDEO.has(id)) return { why: `names the YouTube video ${shown(id)}, which is no id of a video: one is 11 letters, digits, - and _ (the v= of its address)` };
        reads.push({ provider, id });
      } else {
        const split = /^([0-9]+)(?:\/([0-9a-f]+))?$/.exec(id);
        if (!split || !VIMEO_ID.test(split[1]!) || (split[2] !== undefined && !VIMEO_HASH.test(split[2]))) return { why: `names the Vimeo video ${shown(id)}, which is no id of a video: one is digits, with an unlisted video's key after a slash ("76979871/8272103f6e")` };
        reads.push({ provider: "vimeo", id: split[1]!, ...(split[2] ? { hash: split[2] } : {}) });
      }
    }
  }
  const at = said("data-start");
  const startSaid = at === null ? undefined : startOf(at.trim());
  if (at !== null && startSaid === undefined) return { why: `starts at ${shown(at)}, which is no time in it: data-start is whole seconds ("90") or "1m30s", within a day` };
  const asked = said("data-shape");
  if (asked !== null && !(EMBED_SHAPES as readonly string[]).includes(asked)) return { why: `asks for the shape ${shown(asked)}: a player is 16:9, 4:3, 1:1 or 9:16 (data-shape)` };
  /* One shape for the whole list, so the box does not jump between videos: the first's, unless the view says one. */
  const shape: EmbedShape = asked !== null ? (asked as EmbedShape) : reads[0]!.tall ? "9:16" : "16:9";
  return {
    embeds: reads.map((read) => {
      const start = at === null ? read.start : startSaid;
      return { provider: read.provider, id: read.id, ...(read.hash ? { hash: read.hash } : {}), ...(start ? { start } : {}), shape };
    }),
  };
}

/**
 * The (first) video a `<graview-video>` names on a provider, or why it
 * names none, as the rest of a sentence about it ("it …").
 */
export function namedEmbed(said: SaidBy): { readonly embed: NamedEmbed } | { readonly why: string } {
  const named = namedEmbeds(said);
  return "why" in named ? named : { embed: named.embeds[0]! };
}

/** Which video it is, whatever its start and shape: one player is kept for it across a view's drawings. */
export const embedKey = (embed: NamedEmbed): string => `${embed.provider}:${embed.id}${embed.hash ? `/${embed.hash}` : ""}`;

/** How a player is asked for (HQ f-view-video-autoplay-playlist): muted, as a video that starts on its own is; and the page's origin, which the provider's player API answers. */
export interface EmbedWay {
  readonly muted?: boolean;
  /** This page's origin (`location.origin`), where it has one: YouTube's player says when it ended, paused or played only to the origin it was told. */
  readonly origin?: string;
}

/* An origin as a page has one: a scheme, a host and a port, and nothing that could be read as more of the address. */
const ORIGIN = /^https?:\/\/[A-Za-z0-9.-]{1,253}(:[0-9]{1,5})?$/;

/** The player's address, the only one a frame is given: played at once, since a person's press, or a view's muted `autoplay`, asks for it. */
export function embedSrc(embed: NamedEmbed, way: EmbedWay = {}): string {
  const muted = way.muted ? (embed.provider === "youtube" ? "&mute=1" : "&muted=1") : "";
  if (embed.provider === "youtube") {
    const api = way.origin !== undefined && ORIGIN.test(way.origin) ? `&enablejsapi=1&origin=${encodeURIComponent(way.origin)}` : "";
    return `${EMBED_ORIGINS.youtube}/embed/${embed.id}?autoplay=1&playsinline=1&rel=0${muted}${api}${embed.start ? `&start=${embed.start}` : ""}`;
  }
  /* `autopause=0`: a Vimeo player started does not pause another, a banner muted or a video a person pressed; the host keeps one playing at a time itself. */
  return `${EMBED_ORIGINS.vimeo}/video/${embed.id}?autoplay=1&dnt=1&autopause=0${muted}${embed.hash ? `&h=${embed.hash}` : ""}${embed.start ? `#t=${embed.start}s` : ""}`;
}

/** Where the video is watched on the provider's own site: the link that is always there. */
export function embedLink(embed: NamedEmbed): string {
  if (embed.provider === "youtube") return `https://www.youtube.com/watch?v=${embed.id}${embed.start ? `&t=${embed.start}s` : ""}`;
  return `https://vimeo.com/${embed.id}${embed.hash ? `/${embed.hash}` : ""}${embed.start ? `#t=${embed.start}s` : ""}`;
}

/** Which providers a host plays from (`embeds` on a view's definition): every one where it says nothing, none for an empty list. */
export interface EmbedHost {
  readonly providers: readonly EmbedProvider[];
}
export const embedPlays = (provider: EmbedProvider, host: EmbedHost | undefined): boolean => host === undefined || host.providers.includes(provider);

/** A title as a view said it, held to a line. */
export const embedTitle = (said: SaidBy, embed: NamedEmbed): string => {
  const given = (said("aria-label") ?? said("title") ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return given || `A ${EMBED_WORDS[embed.provider]} video`;
};

/*
 * EACH PROVIDER'S OWN PLAYER API, SPOKEN BY THE HOST (HQ
 * f-view-video-autoplay-playlist): what the host posts to a player's frame
 * and what it reads of what the frame posts back, as plain messages. No
 * provider's script is loaded, by the page or by a view: YouTube's player
 * speaks its widget messages to a page that asked with `enablejsapi=1` and
 * its origin, Vimeo's its player.js messages to any page.
 */

/** What a player says the host acts on. */
export type EmbedHeard = "ready" | "playing" | "paused" | "ended" | "unavailable";

/** What the host asks of a player. */
export type EmbedAsk = "listen" | "play" | "pause";

/** What a provider's player posted, read down to what the host acts on; undefined for anything else, or for nothing that reads. */
export function embedHeard(provider: EmbedProvider, data: unknown): EmbedHeard | undefined {
  let said: unknown = data;
  if (typeof data === "string") {
    if (data.length > 20_000) return undefined;
    try {
      said = JSON.parse(data);
    } catch {
      return undefined;
    }
  }
  if (typeof said !== "object" || said === null) return undefined;
  const event = (said as { readonly event?: unknown }).event;
  const info = (said as { readonly info?: unknown }).info;
  if (provider === "youtube") {
    if (event === "onReady" || event === "initialDelivery") return "ready";
    /* Not found or private (100), or its owner lets it play on no other site (101, 150, 153); a bad request or a playback fault is the player's own to say. */
    if (event === "onError") return info === 100 || info === 101 || info === 150 || info === 153 ? "unavailable" : undefined;
    if (event === "onStateChange") return info === 0 ? "ended" : info === 1 ? "playing" : info === 2 ? "paused" : undefined;
    return undefined;
  }
  if (event === "ready") return "ready";
  if (event === "ended") return "ended";
  if (event === "play" || event === "playing") return "playing";
  if (event === "pause") return "paused";
  /* A command of the host's that failed (a play the browser held back) names its method: that is no refusal of the video. */
  if (event === "error") {
    const data = (said as { readonly data?: unknown }).data;
    return typeof data === "object" && data !== null && (data as { readonly method?: unknown }).method !== undefined ? undefined : "unavailable";
  }
  return undefined;
}

/** The messages the host posts to a player's frame for what it asks, each a string, to the provider's one origin. */
export function embedAsks(provider: EmbedProvider, ask: EmbedAsk): readonly string[] {
  if (provider === "youtube") {
    const command = (func: string, args: readonly unknown[] = []) => JSON.stringify({ event: "command", func, args, id: 1, channel: "widget" });
    if (ask === "listen") return [JSON.stringify({ event: "listening", id: 1, channel: "widget" }), command("addEventListener", ["onReady"]), command("addEventListener", ["onStateChange"]), command("addEventListener", ["onError"])];
    return [command(ask === "play" ? "playVideo" : "pauseVideo")];
  }
  if (ask === "listen") return ["ended", "play", "pause", "error"].map((value) => JSON.stringify({ method: "addEventListener", value }));
  return [JSON.stringify({ method: ask })];
}
