import { BannerPart, CardPart, HostButtons, HostPart, Items, MENU_ITEMS_CSS, NotificationsItem, SearchBox, SearchItems, type MenuPartProps } from "./menu-items.js";

/*
 * WHAT THE ONE MENU HOLDS ON A PAGE WITH NO APP (Graview HQ
 * feature:f-host-pages-wear-the-bar), fetched as it is first reached for: the
 * same items `menu-pane.tsx` draws in an app, and none of what only an app
 * has — no seats, no history, no settings a declaration names. Nothing here
 * may import what reaches a store (`menu-items.tsx`).
 */
export function MenuPart(props: MenuPartProps) {
  return (
    <>
      <style>{MENU_ITEMS_CSS}</style>
      {props.which === "banner" ? (
        <BannerPart {...props} />
      ) : props.which === "search" ? (
        <SearchBox {...props} />
      ) : props.which === "card" ? (
        <CardPart {...props} />
      ) : props.which === "host" ? (
        <HostPart {...props} />
      ) : props.which === "segment" ? (
        <Segment {...props} />
      ) : null}
    </>
  );
}

/** One run of the place's own part, in the host's order: its items, its notifications where it has no part of its own, search, its buttons. */
function Segment(props: MenuPartProps) {
  const { segment, searchIn, actions, close } = props;
  if (!segment) return null;
  if ("items" in segment) return <Items items={segment.items} close={close} testId="app-menu-host-items" />;
  if (segment.builtIn === "tools") return <NotificationsItem {...props} />;
  if (segment.builtIn === "search") return searchIn === "app" ? <SearchItems {...props} /> : null;
  if (segment.builtIn === "buttons") return <HostButtons actions={actions} close={close} />;
  return null;
}
