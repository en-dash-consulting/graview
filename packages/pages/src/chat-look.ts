import { layer, layerProperty, LOCAL_LAYERS } from "@graview/core";

/*
 * A ROOM READS AS A CONVERSATION (Graview HQ feature:f-room-page-looks-like-chat).
 *
 * The look of every room, thread and record's comments, in the app's own
 * tokens so it is the app's in light and dark: messages in groups under one
 * name and picture, a day said once where it changes, what may be done with
 * a message kept out of sight until a pointer rests on it or the keyboard
 * reaches it, and the field to write in a single line that grows. Rules, not
 * inline styles, because hovering, a focus within and a phone's lack of a
 * pointer are what decide what shows.
 */

/** How close in time two messages from one person are to be read as one group. */
export const GROUPED_WITHIN_MS = 5 * 60 * 1000;

/** Below this width the window is a phone's: a thread opens in a sheet. */
export const NARROW = "(max-width: 680px)";

export const CHAT_CSS = `
[data-graview-chat]{--gv-chat-hover:color-mix(in srgb,var(--graview-ink) 5%,transparent);--gv-chat-line:color-mix(in srgb,var(--graview-edge) 75%,transparent);--gv-chat-tint:color-mix(in srgb,var(--graview-accent) 16%,var(--graview-panel, var(--graview-ground)))}
[data-graview-chat] .gv-log{overflow-x:clip;overflow-y:visible;padding-inline:10px;margin-inline:-10px;min-width:0;display:flex;flex-direction:column;outline-offset:-2px}
[data-graview-chat] .gv-log[data-fill]{overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;-webkit-mask-image:linear-gradient(to bottom,transparent,#000 16px);mask-image:linear-gradient(to bottom,transparent,#000 16px)}
[data-graview-chat] ol.gv-list{list-style:none;margin:auto 0 0;padding:14px 0 6px}
[data-graview-chat] .gv-day{display:flex;align-items:center;gap:12px;margin:18px 0 6px;font-size:var(--graview-text-small);font-weight:600;color:var(--graview-ink-muted)}
[data-graview-chat] .gv-day::before,[data-graview-chat] .gv-day::after{content:"";flex:1 1 0;border-top:1px solid var(--gv-chat-line)}
[data-graview-chat] .gv-msg{position:relative;display:grid;grid-template-columns:36px minmax(0,1fr);column-gap:12px;padding:2px 10px;margin:0 -10px;border-radius:var(--graview-radius-sm,8px);outline-offset:-2px}
[data-graview-chat] .gv-msg[data-first]{padding-top:8px;margin-top:6px}
[data-graview-chat] .gv-msg[data-reply]{grid-template-columns:24px minmax(0,1fr);column-gap:10px}
[data-graview-chat] .gv-msg:focus{outline:none}
[data-graview-chat] .gv-msg:focus-visible{outline:2px solid var(--graview-accent)}
[data-graview-chat] .gv-msg[data-mentions-me]{background:color-mix(in srgb,var(--graview-accent) 10%,transparent);box-shadow:inset 3px 0 0 var(--graview-accent)}
@media (hover:hover){[data-graview-chat] .gv-msg:hover{background:var(--gv-chat-hover)}[data-graview-chat] .gv-msg[data-mentions-me]:hover{background:color-mix(in srgb,var(--graview-accent) 14%,transparent)}}
[data-graview-chat] .gv-avatar{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;overflow:hidden;flex:none;font-size:.8125rem;font-weight:600;line-height:1;letter-spacing:.02em;background:var(--gv-chat-tint);color:var(--graview-ink);user-select:none}
[data-graview-chat] .gv-avatar[data-mine]{background:var(--graview-accent);color:var(--graview-accent-ink)}
[data-graview-chat] .gv-avatar img{width:100%;height:100%;object-fit:cover;display:block}
[data-graview-chat] .gv-msg[data-reply] .gv-avatar{width:24px;height:24px;font-size:.625rem}
[data-graview-chat] .gv-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px;min-width:0}
[data-graview-chat] .gv-name{font-weight:600;color:var(--graview-ink);overflow-wrap:anywhere}
[data-graview-chat] .gv-when{font-size:var(--graview-text-small);color:var(--graview-ink-muted);font-variant-numeric:tabular-nums}
[data-graview-chat] .gv-side{font-size:.6875rem;line-height:1.9;color:var(--graview-ink-muted);text-align:end;white-space:nowrap;visibility:hidden;font-variant-numeric:tabular-nums}
[data-graview-chat] .gv-msg:hover .gv-side,[data-graview-chat] .gv-msg:focus-within .gv-side{visibility:visible}
[data-graview-chat] .gv-body{color:var(--graview-ink);line-height:1.5;min-width:0}
[data-graview-chat] .gv-removed{margin:0;color:var(--graview-ink-muted);font-style:italic}
[data-graview-chat] .gv-status{display:inline-block;margin:2px 0 0;padding:0 8px;border:1px solid var(--graview-edge);border-radius:999px;font-size:var(--graview-text-small);font-weight:600;color:var(--graview-ink)}
[data-graview-chat] .gv-status[data-status=done]{border-color:color-mix(in srgb,var(--graview-accent) 55%,transparent);background:color-mix(in srgb,var(--graview-accent) 14%,transparent)}
[data-graview-chat] .gv-request{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:2px 0 0}
[data-graview-chat] .gv-request .gv-status{margin:0}
[data-graview-chat] .gv-request-act{box-shadow:none;display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border:1px solid var(--graview-edge);border-radius:999px;background:none;color:var(--graview-accent);font:inherit;font-size:var(--graview-text-small);font-weight:600;cursor:pointer}
[data-graview-chat] .gv-request-act:hover{border-color:var(--graview-edge-bright)}
[data-graview-chat] .gv-request-act:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
[data-graview-chat] .gv-request-act[aria-disabled=true]{opacity:.6;cursor:progress}
[data-graview-chat] .gv-request-said{font-size:var(--graview-text-small);color:var(--graview-ink-muted)}
[data-graview-chat] .gv-request-said[data-result=refused]{color:var(--graview-bad)}
[data-graview-chat] .gv-mention{color:var(--graview-accent);font-weight:600}
[data-graview-chat] .gv-mention[data-me]{color:var(--graview-ink);background:color-mix(in srgb,var(--graview-accent) 28%,transparent);border-radius:3px;padding:0 2px;margin:0 -2px}
[data-graview-chat] .gv-tools{position:absolute;top:-16px;inset-inline-end:10px;display:flex;gap:2px;padding:2px;background-color:var(--graview-ground);background-image:linear-gradient(var(--graview-panel,transparent),var(--graview-panel,transparent));border:1px solid var(--graview-edge);border-radius:var(--graview-radius-sm,8px);box-shadow:var(--graview-lift-low,0 2px 8px rgb(0 0 0/.12));opacity:0;z-index:${LOCAL_LAYERS.over}}
[data-graview-chat] .gv-msg:not([data-first]) .gv-tools{top:-18px}
[data-graview-chat] .gv-msg:hover>.gv-tools,[data-graview-chat] .gv-msg:focus-within>.gv-tools,[data-graview-chat] .gv-tools[data-open]{opacity:1}
@media (hover:none){[data-graview-chat] .gv-tools{pointer-events:none}[data-graview-chat] .gv-msg:focus-within>.gv-tools,[data-graview-chat] .gv-tools[data-open]{pointer-events:auto}[data-graview-chat] .gv-msg{-webkit-touch-callout:none}}
[data-graview-chat] .gv-icon{box-shadow:none;display:inline-grid;place-items:center;min-width:32px;height:30px;padding:0 6px;border:none;border-radius:6px;background:none;color:var(--graview-ink-muted);font:inherit;font-size:var(--graview-text-small);cursor:pointer}
[data-graview-chat] .gv-icon:hover,[data-graview-chat] .gv-icon:focus-visible,[data-graview-chat] .gv-icon[aria-expanded=true]{background:var(--gv-chat-hover);color:var(--graview-ink)}
[data-graview-chat] .gv-icon:focus-visible{outline:2px solid var(--graview-accent);outline-offset:-2px}
[data-graview-chat] .gv-menu{position:fixed;inset:auto;margin:0;min-width:176px;padding:4px;list-style:none;color:var(--graview-ink);background-color:var(--graview-ground);background-image:linear-gradient(var(--graview-panel,transparent),var(--graview-panel,transparent));border:1px solid var(--graview-edge);border-radius:var(--graview-radius-sm,8px);box-shadow:var(--graview-lift-high,0 8px 28px rgb(0 0 0/.18));z-index:var(${layerProperty("popover")},${layer("popover")});overflow:visible}
[data-graview-chat] .gv-menu button{box-shadow:none;display:flex;align-items:center;gap:10px;width:100%;min-height:36px;padding:0 12px;border:none;border-radius:6px;background:none;color:var(--graview-ink);font:inherit;font-size:var(--graview-text-small);text-align:start;cursor:pointer;white-space:nowrap}
@media (hover:none){[data-graview-chat] .gv-menu button{min-height:44px}}
[data-graview-chat] .gv-menu button:hover,[data-graview-chat] .gv-menu button:focus{background:var(--gv-chat-hover);outline:none}
[data-graview-chat] .gv-menu button[data-bad]{color:var(--graview-bad)}
[data-graview-chat] .gv-thread-line{box-shadow:none;justify-self:start;display:inline-flex;align-items:baseline;gap:6px;margin:2px 0 2px -8px;padding:4px 8px;min-height:32px;box-sizing:border-box;border:none;border-radius:6px;background:none;color:var(--graview-accent);font:inherit;font-size:var(--graview-text-small);font-weight:600;cursor:pointer}
[data-graview-chat] .gv-thread-line:hover{background:var(--gv-chat-hover)}
[data-graview-chat] .gv-thread-line:focus-visible{outline:2px solid var(--graview-accent);outline-offset:-2px}
[data-graview-chat] .gv-replies{display:grid;gap:2px;margin:2px 0 8px 47px;padding:2px 0 2px 14px;border-inline-start:2px solid var(--gv-chat-line);min-width:0}
[data-graview-chat] .gv-replies .gv-composer{margin-top:6px}
[data-graview-chat] .gv-replies .gv-box{border-radius:10px;padding-inline-start:12px}
[data-graview-chat] .gv-replies .gv-field{padding:6px 0;font-size:var(--graview-text-small)}
[data-graview-chat] .gv-replies .gv-send{height:34px;width:40px}
[data-graview-chat] .gv-list>.gv-day:first-child{margin-top:0}
[data-graview-chat] .gv-box{display:flex;align-items:flex-end;gap:4px;padding:3px 3px 3px 14px;border:1px solid var(--graview-edge-bright);border-radius:12px;background:var(--graview-panel,var(--graview-ground));transition:border-color .12s,box-shadow .12s}
[data-graview-chat] .gv-box:focus-within{border-color:var(--graview-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--graview-accent) 22%,transparent)}
[data-graview-chat] .gv-field{flex:1 1 auto;width:0;min-width:0;box-sizing:border-box;margin:0;padding:9px 0;border:none;outline:none;background:transparent;color:var(--graview-ink);font:inherit;font-size:var(--graview-text-body);line-height:1.45;resize:none;overflow-y:auto;max-height:12rem}
[data-graview-chat] .gv-field::placeholder{color:var(--graview-ink-muted);opacity:1}
[data-graview-chat] .gv-send{box-shadow:none;flex:none;display:grid;place-items:center;width:44px;height:40px;border:none;border-radius:9px;background:var(--graview-accent);color:var(--graview-accent-ink);cursor:pointer}
[data-graview-chat] .gv-send:disabled{background:transparent;color:var(--graview-ink-muted);cursor:default;opacity:.7}
[data-graview-chat] .gv-send:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
[data-graview-chat] .gv-box:has(.gv-attach){padding-inline-start:3px}
[data-graview-chat] .gv-attach{flex:none;width:40px;height:40px}
[data-graview-chat] .gv-attach[aria-disabled=true]{opacity:.5;cursor:default}
[data-graview-chat] .gv-composer[data-dropping] .gv-box,[data-graview-chat] form[data-dropping] .gv-box{border-style:dashed;border-color:var(--graview-accent)}
[data-graview-chat] .gv-attached{display:grid;gap:4px;margin:0 0 6px}
[data-graview-chat] .gv-attached-list{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
[data-graview-chat] .gv-attached-list>li{position:relative;display:flex}
[data-graview-chat] .gv-attached-off{position:absolute;inset-block-start:-8px;inset-inline-end:-8px;min-width:24px;width:24px;height:24px;padding:0;border-radius:50%;background:var(--graview-panel,var(--graview-ground));border:1px solid var(--graview-edge-bright)}
[data-graview-chat] .gv-attached-said{margin:0;font-size:.75rem;color:var(--graview-ink-muted)}
[data-graview-chat] .gv-pictures{max-width:420px;margin-top:6px}
[data-graview-chat] :is(.gv-hint,.gv-readers){display:block;margin:4px 2px 0;font-size:.75rem;color:var(--graview-ink-muted)}[data-graview-chat] .gv-readers{margin:0 2px 4px}
@media (hover:none){[data-graview-chat] .gv-hint{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}
[data-graview-chat] .gv-edit-keys{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:4px;font-size:.75rem;color:var(--graview-ink-muted)}
[data-graview-chat] .gv-edit-keys button{box-shadow:none;border:none;background:none;padding:6px 2px;color:var(--graview-accent);font:inherit;font-weight:600;cursor:pointer}
[data-graview-chat] .gv-jump{position:absolute;inset-inline-start:50%;bottom:12px;transform:translateX(-50%);display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;border:1px solid var(--graview-edge);border-radius:var(--graview-radius-sm,8px);background-color:var(--graview-ground);background-image:linear-gradient(var(--graview-panel,transparent),var(--graview-panel,transparent));color:var(--graview-ink);font:inherit;font-size:var(--graview-text-small);font-weight:600;box-shadow:var(--graview-lift-low,0 2px 8px rgb(0 0 0/.14));cursor:pointer;z-index:${LOCAL_LAYERS.over}}
[data-graview-chat] .gv-jump:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
[data-graview-chat] .gv-conversation>a:hover,[data-graview-chat] .gv-conversation>button:hover{background:var(--gv-chat-hover)}
[data-graview-chat] .gv-empty{margin:auto 0 0;padding:8px 0 12px;color:var(--graview-ink-muted)}
dialog.gv-sheet{box-sizing:border-box;position:fixed;inset:auto 0 0 0;margin:0;width:100%;max-width:100%;max-height:min(88dvh,calc(100dvh - 24px));padding:0;border:none;border-radius:16px 16px 0 0;background:var(--graview-ground);color:var(--graview-ink);box-shadow:var(--graview-lift-high,0 -8px 32px rgb(0 0 0/.24));display:flex;flex-direction:column}
dialog.gv-sheet:not([open]){display:none}
dialog.gv-sheet::backdrop{background:rgb(0 0 0/.42)}
dialog.gv-sheet .gv-sheet-head{display:flex;align-items:center;gap:8px;padding:10px 8px 8px 20px;border-bottom:1px solid var(--gv-chat-line)}
dialog.gv-sheet .gv-sheet-head h3{margin:0;flex:1 1 auto;min-width:0;font-size:var(--graview-text-body)}
dialog.gv-sheet .gv-sheet-head p{margin:2px 0 0;font-size:var(--graview-text-small);font-weight:400;color:var(--graview-ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
dialog.gv-sheet .gv-sheet-close{width:44px;height:44px;flex:none}
dialog.gv-sheet .gv-replies{margin:0;padding:8px 20px max(12px,env(safe-area-inset-bottom,0px));border:none;overflow-y:auto;overscroll-behavior:contain}
`;
