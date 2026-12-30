/**
 * `@graview/core/storage/windows`: THE WINDOWS A HOST HOLDS OPEN ON A PORT
 * STORE (`portWindows`), each told what a commit moved in it, and the live
 * protocol's server end over them (`windowAskOf`), which also answers a
 * socket's finds, history, offers and previews. Apart from
 * `@graview/core/storage`, so a host that opens, pages, counts and acts
 * through a port and holds no window open loads none of it
 * (docs/storage-port.md).
 */
export { portWindows } from "./port-windows.js";
export type { PortWindows } from "./port-windows.js";
export type { PortRecordWindow, PortWindow, RecordLinks, RecordPage, RecordWindowAsk, RecordWindowOptions, RecordWindowUpdate, WindowUpdate } from "./port-windows.js";
export { windowAskOf } from "./window-ask.js";
export type { RecordWindowCaughtUp, RecordWindowOpened, RecordWindowPage, RecordWindowTold, WindowAsk, WindowAskOptions, WindowCaughtUp, WindowConnectOptions, WindowLimits, WindowOpened, WindowPage, WindowRefused, WindowRefusalReason, WindowSocket, WindowTold } from "./window-ask.js";
export type { WindowFound, WindowHistory, WindowMayRun, WindowPreview } from "./window-ask.js";
