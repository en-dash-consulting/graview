/*
 * THE ZONES A STORE READS ITS CLOCK IN, worked out from the options a host
 * hands it (`StoreOptions.timeZone`, `StoreOptions.appTimeZone`). The memory
 * store and a store served through its port (`openPortStore`) both read
 * them here, so a sight's day, a window by day and the instant a seat's
 * answer next turns are judged in one zone wherever the app is kept.
 */

/** What of a store's options says its zones. */
export interface ZoneOptions {
  readonly timeZone?: string | undefined;
  readonly appTimeZone?: string | null | undefined;
}

/** The zone the app declares: `appTimeZone`, else `timeZone`; none where the host said `appTimeZone: null`. */
export function appZoneOf(options: ZoneOptions): string | undefined {
  return options.appTimeZone === null ? undefined : (options.appTimeZone ?? options.timeZone);
}

/**
 * The zone the store's day is in: the app's, else UTC's where the host gave
 * only its own clock (`timeZone` with `appTimeZone: null`), else none. What
 * `today()` says, the day a sight's time test is judged on, and the
 * midnight the day turns at.
 */
export function dayZoneOf(options: ZoneOptions): string | undefined {
  return appZoneOf(options) ?? (options.timeZone ? "UTC" : undefined);
}
