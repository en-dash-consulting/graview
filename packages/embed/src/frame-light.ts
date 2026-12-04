import { markServed, Store, type AnySchema, type GraviewApp, type Scheme, type TalkSwitch } from "@graview/core";
import { useEffect, useState } from "react";

/*
 * WHAT A FACE WITH NO BAR NEEDS OF THE FRAME: a store from a declaration and
 * the host page's scheme as it changes. Apart from `./frame.tsx` so a
 * visitor's form (`./form.tsx`, Roadmap f-public-forms) takes them without
 * the bar, the notices and the first look.
 */

/** What a host said of chat and talk, as a store made from the app is opened with them. */
export const storeSwitches = (said: { readonly chat?: boolean | undefined; readonly talk?: TalkSwitch | undefined; readonly readOnly?: boolean | undefined }): { readonly chat?: boolean; readonly talk?: TalkSwitch; readonly readOnly?: boolean } => ({ ...(said.chat === false ? { chat: false } : {}), ...(said.talk ? { talk: said.talk } : {}), ...(said.readOnly === true ? { readOnly: true } : {}) });

/**
 * A store from a declaration and a seed: the app's own policy, in memory.
 * With `chat: false`, chat off (Graview HQ feature:f-host-turns-chat-off):
 * no act that posts, edits or removes a message, and nothing of chat drawn
 * or routed. With `readOnly`, no act at all
 * (Graview HQ feature:f-embed-read-only-mount).
 */
export function storeOf<S extends AnySchema>(app: GraviewApp<S>, seed: { readonly nodes: readonly unknown[]; readonly edges: readonly unknown[] } | undefined, options: { readonly chat?: boolean; readonly talk?: TalkSwitch; readonly readOnly?: boolean } = {}): Store<S> {
  // Made from what a page was handed: never read as a host's own store (`offersTouches`).
  return markServed(new Store<S>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    invariants: app.invariants ?? [],
    ...(seed ? { snapshot: seed as never } : {}),
    ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}), ...(app.tidying ? { tidying: app.tidying } : {}),
    ...(app.intelligence ? { intelligence: app.intelligence } : {}),
    ...(options.chat === false ? { chat: false } : {}),
    // The host's rooms (Graview HQ feature:f-talk-to-the-app), folded in where the store opens.
    ...(options.talk ? { talk: options.talk } : {}),
    // Read only (Graview HQ feature:f-embed-read-only-mount): no act taken here, by anybody.
    ...(options.readOnly ? { readOnly: true } : {}),
    // The app's day: today() is the date in its zone, as a server's store reads it (Roadmap f-app-time-zone).
    ...(app.brand?.timeZone ? { timeZone: app.brand.timeZone } : {}),
  } as never));
}

/**
 * The host page's scheme: an explicit `data-theme`, else the scheme the
 * app prefers (`brand.scheme`, FR-124), else the system's preference.
 */
export function hostScheme(preferred?: Scheme | "auto"): Scheme {
  if (typeof document === "undefined") return preferred === "dark" ? "dark" : "light";
  const stamped = document.documentElement.dataset["theme"];
  if (stamped === "dark" || stamped === "light") return stamped;
  if (preferred === "dark" || preferred === "light") return preferred;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * THE HOST PAGE'S SCHEME, AS IT CHANGES. Read once, an embed kept the
 * scheme the page had when it mounted: a host that stamps `data-theme` when
 * its own toggle is pressed (or a widget's glue, when the chat says the
 * theme changed) left the embed in the other one.
 */
export function useHostScheme(follow: boolean, preferred?: Scheme | "auto"): Scheme {
  const [scheme, setScheme] = useState<Scheme>(() => hostScheme(preferred));
  useEffect(() => {
    if (!follow || typeof document === "undefined") return;
    const read = () => setScheme(hostScheme(preferred));
    read();
    const stamped = new MutationObserver(read);
    stamped.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const media = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
    media?.addEventListener?.("change", read);
    return () => {
      stamped.disconnect();
      media?.removeEventListener?.("change", read);
    };
  }, [follow, preferred]);
  return scheme;
}
