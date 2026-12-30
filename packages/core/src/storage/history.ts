/**
 * `@graview/core/storage/history`: WORDS FOUND AND THE APP'S HISTORY PAGED
 * THROUGH A PORT STORE (`find`, `historyPage`), each as its seat is served
 * it. Apart from `@graview/core/storage`, so a host that only opens, pages,
 * counts and acts loads none of it.
 */
export { find, historyPage, momentsFrom } from "./port-history.js";
export type { PortFindAsk, PortFound, PortHistoryArchive, PortHistoryAsk, PortHistoryPage } from "./port-find.js";
