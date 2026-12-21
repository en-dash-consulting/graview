/*
 * A PAGE'S STORE IS NEVER THE JUDGE (Graview HQ feature:f-host-links-after-0-3-5):
 * what a server that serves others or is handed the host asks of its store. On no page.
 */
/** Why a page's store (`StoreOptions.hostLinksJudgedByServer`) may not stand where links to the host's records are judged. */
export const HOST_LINKS_JUDGED_ELSEWHERE = "hostLinksJudgedByServer is for a page's own store, whose server judges each link to the host's records again: a store that holds the host, judges links or serves others must judge them itself.";

/**
 * REFUSE A PAGE'S STORE WHERE IT WOULD BE THE JUDGE (Graview HQ
 * feature:f-host-links-after-0-3-5): a store made with
 * `hostLinksJudgedByServer` is a page's own: it is refused where a store
 * is served to others or handed the host. Throws there; `where` says which door.
 */
export function refuseHostLinksJudgedElsewhere(store: { readonly hostLinksJudgedByServer?: boolean }, where: string): void {
  if (store.hostLinksJudgedByServer === true) throw new TypeError(`${where}: ${HOST_LINKS_JUDGED_ELSEWHERE}`);
}
