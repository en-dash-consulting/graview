import { useGraviewIfAny, usePlayback } from "@graview/react/provider";

/**
 * WHETHER THIS FACE OFFERS THE APP'S HISTORY: a playback to show it with,
 * and a declaration that does not switch it off (`pages: { history: false }`,
 * an app whose graph is its seed alone). Every way into the timeline asks
 * it — the app menu's History, Activity's "As it was", and the timeline's
 * place, where a host's `showHistory()` is heard — so switched off, none
 * is drawn and the host is told `false`. Read from the app the provider
 * holds as well as from the views' arrangement: a registry the declared
 * lenses were never registered on, or one a host arranged anew, still
 * says what the declaration does.
 */
export function useHistoryOffered(): boolean {
  const playback = usePlayback();
  const graview = useGraviewIfAny();
  return playback !== null && graview?.views.arrangement?.()?.history !== false && graview?.app?.pages?.history !== false;
}
