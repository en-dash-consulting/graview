/**
 * @graview/hub — the local hub (FR-242, experimental).
 *
 * One process on this machine that knows the Graview apps a person
 * registered with it, opens each at its address (`/@<space>/<app>/`) and
 * gives an agent each app's own tools (`/@<space>/<app>/mcp`), under that
 * app's own rules and sight; and finds and routes across every app here
 * (`LocalUniverseHost`, over `./runtime`). `graview hub` dispatches to `./cli`; this entry
 * is the pieces, for a host or a test that runs the hub in its own process.
 */
export { formatAddress, parseAddress, slugOf } from "./address.js";
export type { AppAddress } from "./address.js";
export { currentOf, hubPathOf, listApps, sayApp } from "./apps.js";
export type { ListedApp, ListedCheckout } from "./apps.js";
export { gitFacts, hasStore, holderOf, readCheckout, stateOf, storeOf } from "./checkout.js";
export type { AppState, Checkout, GitFacts } from "./checkout.js";
export { HUB_PORT, hubFiles, hubHome } from "./home.js";
export { registerFolder, unregister, useFolder } from "./register.js";
export type { Registered, RegisterRequest } from "./register.js";
export { addCheckout, addressOfPath, COLLECTION_FOLDERS, emptyRegistry, folderAddress, folderNameOf, HUB_PERSON, readRegistry, removeFrom, useCheckout, writeRegistry } from "./registry.js";
export type { AddOptions, Added, RegisteredApp, RegisteredCheckout, Registry } from "./registry.js";
export { folderAsked, lookAtFolder, SCAN_SKIPS, scanForApps } from "./scan.js";
export type { LookOptions, ScanOptions, ScanSkip } from "./scan.js";
export { startHub } from "./server.js";
export { hubPerson, LocalUniverseHost, seatInApp } from "./universe.js";
export type { AnswersAt, LocalUniverseOptions } from "./universe.js";
export type { HubOptions, HubPreview, RunningHub } from "./server.js";
