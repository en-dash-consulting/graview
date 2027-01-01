/**
 * The headers a request carries its seat in — what the framework's own
 * clients send, and what `serveStore` reads ONLY when the host says it
 * trusts them (`trustSeatHeaders`). A header is a claim anybody who can
 * reach the server can make, so a store open to a network asks its own
 * `seatOf` instead (FR-06).
 */
import { chainOf, type Principal } from "@graview/core";

export const SEAT_HEADERS = {
  seat: "x-graview-seat",
  roles: "x-graview-roles",
  /** `agent`, `system`, `rule`; absent is a person. */
  kind: "x-graview-kind",
  /** The seat's own name, URI-encoded. */
  name: "x-graview-name",
  /** The person an agent acts for, their roles, and their name. */
  for: "x-graview-for",
  forRoles: "x-graview-for-roles",
  forName: "x-graview-for-name",
  /**
   * Who at the screen, under the seat: a profile's id and its name,
   * URI-encoded. Believed exactly when the seat is: a host that does not
   * trust headers says a profile in its own `seatOf`, and either way a
   * profile is only ever its own account's (`profilePersonId`).
   */
  profile: "x-graview-profile",
  profileName: "x-graview-profile-name",
  forProfile: "x-graview-for-profile",
  forProfileName: "x-graview-for-profile-name",
  /**
   * What the calls come through — `web`, `mcp:Claude` — believed exactly
   * when the seat is, and otherwise ignored: the channel is the host's
   * word, never the client's (FR-52).
   */
  via: "x-graview-via",
  /**
   * A visitor's seat: `<flags>:<key>`, the flags `s` for a seat no one
   * person holds (`Principal.shared`), `v` for a `visitor` and `l` for a
   * person on a link who is not a member (`Principal.linkVisitor`), the key the
   * one visitor behind it (`Principal.visitorKey`, URI-encoded); and the
   * same for the person an agent acts for. Believed exactly when the seat
   * is, so a remote store keeps each visitor's own as a store on the page
   * does.
   */
  visitor: "x-graview-visitor",
  forVisitor: "x-graview-for-visitor",
  /**
   * The seat whose sight bounds this one (`Principal.boundBy`, Graview HQ
   * feature:f-seat-bounded-by-another-seat), and the one bounding the person
   * an agent acts for: each as URI-encoded JSON of every part of a seat its
   * sight reads (`boundSaid`). Believed exactly when the seat is; it only
   * ever narrows what the seat is served.
   */
  within: "x-graview-within",
  forWithin: "x-graview-for-within",
  /**
   * The record the request was let in by (`Principal.credential`, Graview
   * HQ feature:f-principal-names-its-grant), and the one of the person an
   * agent acts for, URI-encoded. Believed exactly when the seat is.
   */
  credential: "x-graview-credential",
  forCredential: "x-graview-for-credential",
  /**
   * Whether the seat is served the app's past (`Principal.seesPast`), and
   * the person an agent acts for: `1` or `0`. Absent, the seat is judged as
   * one that said nothing; anything else is `0`. Believed exactly when the
   * seat is.
   */
  past: "x-graview-past",
  forPast: "x-graview-for-past",
} as const;

/** `Principal.seesPast` as `SEAT_HEADERS.past` says it. */
export const pastSaid = (seesPast: boolean): string => (seesPast ? "1" : "0");

/** `SEAT_HEADERS.past` read back: absent says nothing, and anything but `1` is the present alone. */
export const pastRead = (said: string | null): { seesPast?: boolean } => (said === null ? {} : { seesPast: said === "1" });

/** A seat's parts as a bound is said in `SEAT_HEADERS.within`: what its sight reads, nothing else. */
interface SaidSeat {
  readonly kind: string;
  readonly id?: string;
  readonly roles?: readonly string[];
  readonly profile?: { readonly id: string; readonly name: string };
  readonly shared?: true;
  readonly linkVisitor?: true;
  readonly visitorKey?: string;
  readonly credential?: string;
  readonly seesPast?: boolean;
  readonly onBehalfOf?: SaidSeat;
  readonly boundBy?: SaidSeat;
}

interface SeatParts {
  readonly kind: string;
  readonly id?: string | undefined;
  readonly roles?: readonly string[] | undefined;
  readonly profile?: { readonly id: string; readonly name: string } | undefined;
  readonly shared?: boolean | undefined;
  readonly linkVisitor?: boolean | undefined;
  readonly visitorKey?: string | undefined;
  readonly credential?: string | undefined;
  readonly seesPast?: boolean | undefined;
  readonly onBehalfOf?: SeatParts | undefined;
  readonly boundBy?: SeatParts | undefined;
}

/** How deep a bound is said and read: past it, a header is refused whole. */
const BOUND_DEPTH = 8;

function partsOf(seat: SeatParts, depth: number): SaidSeat {
  // Down the chain of agents it acts for, eight seats deep at most with its bounds.
  const chain = chainOf(seat as Principal) as readonly SeatParts[] | undefined;
  if (!chain || depth + chain.length > BOUND_DEPTH) throw new Error("A seat bounded past eight seats deep is not said in headers.");
  let below: SaidSeat | undefined;
  for (let at = chain.length - 1; at >= 0; at -= 1) below = oneSaid(chain[at]!, depth + at, below);
  return below!;
}

/** One seat as a bound says it, with whom it acts for said already (`below`). */
function oneSaid(seat: SeatParts, depth: number, below: SaidSeat | undefined): SaidSeat {
  return {
    kind: seat.kind,
    ...(seat.id !== undefined ? { id: seat.id } : {}),
    ...(seat.roles ? { roles: [...seat.roles] } : {}),
    ...(seat.profile ? { profile: { id: seat.profile.id, name: seat.profile.name } } : {}),
    ...(seat.shared ? { shared: true as const } : {}),
    ...(seat.linkVisitor ? { linkVisitor: true as const } : {}),
    ...(seat.visitorKey !== undefined ? { visitorKey: seat.visitorKey } : {}),
    ...(seat.credential !== undefined ? { credential: seat.credential } : {}),
    ...(typeof seat.seesPast === "boolean" ? { seesPast: seat.seesPast } : {}),
    ...(below ? { onBehalfOf: below } : {}),
    ...(seat.boundBy ? { boundBy: partsOf(seat.boundBy, depth + 1) } : {}),
  };
}

/** A bound as `SEAT_HEADERS.within` carries it: every part of the seat its sight reads, the seats it acts for and is bounded by too. */
export function boundSaid(bound: SeatParts): string {
  return encodeURIComponent(JSON.stringify(partsOf(bound, 0)));
}

function seatRead(said: unknown, kinds: ReadonlySet<string>, depth: number): SaidSeat | undefined {
  if (depth >= BOUND_DEPTH || !said || typeof said !== "object") return undefined;
  const one = said as Record<string, unknown>;
  const text = (value: unknown) => value === undefined || typeof value === "string";
  if (typeof one["kind"] !== "string" || !kinds.has(one["kind"]) || !text(one["id"]) || !text(one["visitorKey"]) || !text(one["credential"])) return undefined;
  const roles = one["roles"];
  if (roles !== undefined && !(Array.isArray(roles) && roles.every((role) => typeof role === "string"))) return undefined;
  const profile = one["profile"] as { id?: unknown; name?: unknown } | undefined;
  if (profile !== undefined && (typeof profile !== "object" || profile === null || typeof profile.id !== "string" || typeof profile.name !== "string")) return undefined;
  const nested = (key: "onBehalfOf" | "boundBy") => {
    if (one[key] === undefined) return {};
    const read = seatRead(one[key], kinds, depth + 1);
    return read === undefined ? undefined : { [key]: read };
  };
  const acting = nested("onBehalfOf");
  const within = nested("boundBy");
  if (acting === undefined || within === undefined) return undefined;
  return {
    kind: one["kind"],
    ...(one["id"] !== undefined ? { id: one["id"] as string } : {}),
    ...(roles !== undefined ? { roles: roles as string[] } : {}),
    ...(profile !== undefined ? { profile: { id: profile.id as string, name: profile.name as string } } : {}),
    ...(one["shared"] === true ? { shared: true as const } : {}),
    ...(one["linkVisitor"] === true ? { linkVisitor: true as const } : {}),
    ...(one["visitorKey"] !== undefined ? { visitorKey: one["visitorKey"] as string } : {}),
    ...(one["credential"] !== undefined ? { credential: one["credential"] as string } : {}),
    // Said as anything but `true`, the present alone.
    ...(one["seesPast"] !== undefined ? { seesPast: one["seesPast"] === true } : {}),
    ...acting,
    ...within,
  };
}

/**
 * A bound read back from `SEAT_HEADERS.within`, its kinds among `kinds`
 * (never the system's: it only narrows). Undefined where the header is
 * absent; `false` where it is there and cannot be read, which a server
 * refuses rather than serve the seat unbounded.
 */
export function boundRead(said: string | null, kinds: ReadonlySet<string>): SaidSeat | undefined | false {
  if (!said) return undefined;
  try {
    return seatRead(JSON.parse(decodeURIComponent(said)), kinds, 0) ?? false;
  } catch {
    return false;
  }
}

/**
 * THE RUN'S KEY (`graview serve` on loopback). Loopback is this machine, but
 * this machine is not one person: another account on it, or any program
 * that is no browser, reaches 127.0.0.1 and says no `Origin`. So `graview
 * serve` mints a secret each time it starts and believes a seat only from a
 * request that carries it — in `x-graview-key`, in the `graview_key` query
 * parameter (a page's WebSocket, which cannot set a header), or in the
 * `graview_key_<port>` cookie a page is given for opening the printed address
 * (named for the port: a browser sends a cookie to every port of a host).
 */
export const SERVE_KEY = {
  header: "x-graview-key",
  param: "graview_key",
  cookie: "graview_key",
} as const;

/**
 * An address `graview serve` printed, taken apart: where the store is (no
 * trailing slash), the key its `graview_key` parameter carries, and the
 * headers to send there — a host's own, with the key as `x-graview-key`
 * unless they say one already.
 */
export function servedAddress(address: string, headers: Readonly<Record<string, string>> = {}): { readonly url: string; readonly key?: string; readonly headers: Readonly<Record<string, string>> } {
  try {
    const url = new URL(address);
    const key = url.searchParams.get(SERVE_KEY.param);
    if (key) {
      url.searchParams.delete(SERVE_KEY.param);
      return { url: url.origin + url.pathname.replace(/\/$/, "") + url.search, key, headers: { [SERVE_KEY.header]: key, ...headers } };
    }
  } catch {
    // Not an address of its own (a path on the page's server): it carries no key.
  }
  return { url: address.replace(/\/$/, ""), headers };
}
