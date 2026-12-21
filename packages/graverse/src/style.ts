import { LOCAL_LAYERS } from "@graview/core";

/*
 * THE GRAVERSE'S LOOK: a dark ground, light where things are, words only
 * where they help. One stylesheet, put in the page once.
 */
export const STYLE = `
.gv{--gv-ink:#e8ecf4;--gv-dim:#9aa3b6;--gv-faint:#6f7a90;--gv-hair:rgba(170,185,220,.18);--gv-glass:rgba(10,13,22,.82);--gv-warm:#e2bd78;--gv-warm-ink:#ffe2a6;
--gv-sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;--gv-mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;
position:fixed;inset:0;overflow:hidden;color:var(--gv-ink);font:400 0.875rem/1.5 var(--gv-sans);color-scheme:dark;
background:radial-gradient(120% 90% at 55% 40%,#0d111d 0%,#070910 55%,#030408 100%)}
.gv *{box-sizing:border-box}
.gv button:where(:not(.gv-bar *)),.gv input:where(:not(.gv-bar *)){font:inherit;color:inherit}
.gv :focus-visible{outline:2px solid #9fb4ff;outline-offset:2px}
.gv .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.gv-stage{position:absolute;inset:0}
.gv-stage canvas{display:block;width:100%;height:100%;outline:none;touch-action:none}
/* The drawing arrives once, whole: it fades in as it comes in from everything to the space changed most lately. */
.gv-stage canvas,.gv-labels{animation:gv-arrive .7s ease-out both}
@keyframes gv-arrive{from{opacity:0}}
.gv-stage canvas:focus-visible{outline:2px solid rgba(159,180,255,.5);outline-offset:-4px}
.gv-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.gv-lb{position:absolute;left:0;top:0;white-space:nowrap;pointer-events:none;padding:2px 4px;text-shadow:0 0 8px #05070c,0 0 3px #05070c;color:#dfe5f1;will-change:transform}
.gv-lb.space{font:500 0.6875rem/1 var(--gv-sans);letter-spacing:.22em;text-transform:uppercase;color:#a9b4cc}
.gv-lb.app{font:400 0.8125rem/1.25 var(--gv-sans);text-align:left;padding-left:10px;border-left:1px solid rgba(190,202,235,.4)}
.gv-lb.app.left{text-align:right;padding-left:4px;padding-right:10px;border-left:0;border-right:1px solid rgba(190,202,235,.4)}
.gv-lb.app small,.gv-lb.kind small{display:block;font:400 0.6875rem var(--gv-mono);color:var(--gv-dim)}
.gv-lb.kind{font:400 0.7188rem/1.2 var(--gv-sans);color:#c2cadb;text-align:center}
.gv-lb.kind small{display:inline;margin-left:6px;color:var(--gv-faint)}
.gv-lb.found{border-left-color:var(--gv-warm)}
.gv-lb.found small{color:var(--gv-warm-ink)}
.gv-lb.record{font:400 0.75rem/1.2 var(--gv-sans);color:#f1f4fa}
.gv-lb.record.hit{color:var(--gv-warm-ink)}
.gv-lb:hover,.gv-lb.on{color:#fff}
.gv-lb.line{font:400 0.6875rem/1.2 var(--gv-sans);color:var(--gv-warm-ink);padding:1px 6px;background:rgba(7,9,16,.72);border-radius:2px}
.gv-veil{position:absolute;inset:0 auto 0 0;width:420px;pointer-events:none;background:linear-gradient(90deg,rgba(5,7,12,.92) 0%,rgba(5,7,12,.78) 62%,rgba(5,7,12,0) 100%)}
.gv-you{position:absolute;top:10px;right:16px}
.gv-person{position:relative;pointer-events:auto;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:30px;padding:0 4px;border:0;border-radius:10px;background:none;color:var(--gv-ink);line-height:0;cursor:pointer;text-decoration:none}
.gv-person::before{content:"";position:absolute;inset:calc(50% - 22px) 0}
span.gv-person{cursor:default}
.gv-person:is(:hover,:focus-visible){background:rgba(255,255,255,.08)}
.gv-top{position:absolute;top:calc(18px + var(--gv-barred,0px));left:24px;right:104px;display:flex;align-items:baseline;gap:20px;pointer-events:none;min-width:0}
.gv-mark{font:300 0.9375rem/1 var(--gv-sans);letter-spacing:.34em;text-transform:uppercase;margin:0;white-space:nowrap}
/* Under a host's bar, an app bar's height: the rest of the page stands that much lower. */
.gv-bar{position:absolute;inset:0 0 auto;z-index:${LOCAL_LAYERS.raised};height:48px;background:#0b0e18}
.gv.barred{--gv-barred:48px}
.gv-bar .gv-mark{padding:17px 24px}
.gv-crumbs{display:flex;gap:8px;align-items:baseline;pointer-events:auto;color:var(--gv-dim);min-width:0;overflow:hidden}
.gv-crumbs ol{display:flex;gap:8px;list-style:none;margin:0;padding:0;min-width:0}
.gv-crumbs li{display:flex;gap:8px;min-width:0}
.gv-crumbs li+li::before{content:"/";color:var(--gv-faint)}
.gv-crumbs button{background:none;border:0;padding:2px 0;cursor:pointer;color:var(--gv-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px}
.gv-crumbs button:hover{color:var(--gv-ink)}
.gv-crumbs [aria-current]{color:var(--gv-ink);cursor:default}
.gv-pill{margin-left:auto;pointer-events:auto;display:flex;align-items:center;gap:10px;padding:4px 5px 4px 14px;border:1px solid rgba(226,189,120,.55);border-radius:20px;background:rgba(40,30,12,.7);color:#ecd6a8;white-space:nowrap;max-width:46vw;overflow:hidden}
.gv-pill[hidden]{display:none}
.gv-pill b{font-weight:500;color:#fff;overflow:hidden;text-overflow:ellipsis}
.gv-pill button{padding:2px 10px;border:0;border-radius:12px;background:rgba(226,189,120,.25);cursor:pointer}
.gv-pill button:hover{background:rgba(226,189,120,.42)}
.gv-index{position:absolute;top:calc(60px + var(--gv-barred,0px));bottom:52px;left:24px;width:300px;display:flex;flex-direction:column;min-height:0}
.gv-find input{width:100%;padding:9px 2px;background:none;color:var(--gv-ink);border:0;border-bottom:1px solid var(--gv-hair);border-radius:0;font:300 1rem/1.2 var(--gv-sans)}
.gv-find input::placeholder{color:var(--gv-faint)}
.gv-find input:focus{outline:none;border-bottom-color:rgba(200,212,245,.7)}
.gv.searching .gv-find input{border-bottom-color:var(--gv-warm)}
.gv-names{display:flex;justify-content:flex-end;margin-top:4px}
.gv-names[hidden]{display:none}
.gv .gv-by-folder{text-decoration:none;display:inline-flex;align-items:center;gap:6px}
.gv-by-folder::before{content:"";width:18px;height:10px;border-radius:6px;border:1px solid var(--gv-faint);box-sizing:border-box;background:radial-gradient(circle at 4px 50%,var(--gv-faint) 2.5px,transparent 3px)}
.gv-by-folder[aria-checked=true]{color:var(--gv-ink)}
.gv-by-folder[aria-checked=true]::before{border-color:#9fb4ff;background:radial-gradient(circle at 12px 50%,#9fb4ff 2.5px,transparent 3px)}
.gv-by-folder:focus-visible{outline:1px solid rgba(200,212,245,.7);outline-offset:2px}
.gv-list{overflow-y:auto;margin-top:6px;padding-right:6px;min-height:0;scrollbar-width:thin;scrollbar-color:#2a3145 transparent}
.gv h3{margin:18px 0 4px;font:500 0.6562rem/1.2 var(--gv-sans);letter-spacing:.16em;text-transform:uppercase;color:var(--gv-faint)}
.gv-list ul,.gv-detail ul{list-style:none;margin:0;padding:0}
.gv-row{display:flex;gap:10px;align-items:baseline;width:100%;text-align:left;padding:5px 6px 5px 0;background:none;border:0;cursor:pointer;color:#c8cfdd;text-decoration:none}
.gv-row:hover{color:#fff}
.gv-row .t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gv-row .n{margin-left:auto;color:var(--gv-dim);white-space:nowrap;font:400 0.75rem var(--gv-mono)}
.gv-row.space{color:var(--gv-ink);font-weight:500;margin-top:6px}
.gv-row.app{padding-left:14px}
.gv-row.on{color:#fff}
.gv-row.on .t::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#9fb4ff;margin-right:8px;vertical-align:1px}
.gv-row.dark .t{color:var(--gv-faint)}
.gv-note{display:block;width:100%;text-align:left;line-height:1.4;padding:5px 6px 5px 10px;border:0;border-left:1px solid var(--gv-hair);background:none;margin-bottom:4px;color:#c8cfdd;cursor:pointer}
.gv-note:hover{border-left-color:var(--gv-warm);color:#fff}
.gv-count{margin-top:12px;color:var(--gv-dim)}
.gv-count b{font:300 1.5rem/1 var(--gv-sans);color:#fff;margin-right:4px}
.gv-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.gv-chip{padding:2px 10px;border:1px solid rgba(226,189,120,.6);border-radius:12px;background:none;cursor:pointer;color:#ecd6a8;font-size:0.7812rem}
.gv-chip:hover{border-color:var(--gv-warm);color:#fff}
.gv-chip.plain{border-color:var(--gv-hair);color:#c8cfdd}
.gv-group{display:flex;justify-content:space-between;gap:10px;width:100%;margin:14px 0 2px;padding:0 6px 3px 0;border:0;border-bottom:1px solid var(--gv-hair);background:none;cursor:pointer;color:#ecd6a8;font-size:0.8125rem;text-align:left}
.gv-group .n{color:var(--gv-dim);font:400 0.75rem var(--gv-mono)}
.gv-group:hover{color:#fff}
.gv-hit{display:block;padding:5px 6px 5px 0;color:#d5dbe8;text-decoration:none}
.gv-hit:hover .l{color:#fff;text-decoration:underline}
.gv-hit .l1{display:flex;gap:10px;align-items:baseline}
.gv-hit .l{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gv-hit .n{margin-left:auto;color:var(--gv-faint);font-size:0.75rem;white-space:nowrap}
.gv-why{display:block;margin:1px 0 0 0;font-size:0.75rem;line-height:1.4;color:var(--gv-dim);overflow-wrap:anywhere}
.gv-why i{font-style:normal;color:var(--gv-faint);margin-right:6px}
.gv mark{background:none;color:#ffd98a;font-weight:500}
.gv-said{color:var(--gv-dim);margin:10px 0}
.gv-said code{font:0.75rem var(--gv-mono);color:#c8cfdd}
.gv-ask{margin-top:6px;padding:4px 12px;background:none;border:1px solid var(--gv-hair);border-radius:3px;cursor:pointer;color:#c8cfdd}
.gv-ask:hover{border-color:rgba(200,212,245,.55);color:#fff}
.gv-detail{position:absolute;top:calc(60px + var(--gv-barred,0px));right:24px;width:320px;max-height:calc(100% - 120px - var(--gv-barred,0px));overflow-y:auto;padding:16px 18px 18px;background:var(--gv-glass);border:1px solid var(--gv-hair);border-radius:4px;backdrop-filter:blur(14px)}
.gv-detail[hidden]{display:none}
.gv-over{font:500 0.6562rem/1.3 var(--gv-sans);letter-spacing:.16em;text-transform:uppercase;color:var(--gv-faint)}
.gv-detail h2{margin:6px 0 2px;font:300 1.375rem/1.2 var(--gv-sans);overflow-wrap:anywhere}
.gv-detail h2:focus{outline:none}
.gv-detail h2:focus-visible{outline:2px solid #9fb4ff}
.gv-detail p{margin:6px 0 0;color:var(--gv-dim)}
.gv-detail dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:14px 0 4px}
.gv-detail dt{color:var(--gv-faint)}
.gv-detail dd{margin:0;overflow-wrap:anywhere}
.gv-open{display:inline-block;margin-top:14px;padding:8px 16px;border-radius:4px;background:#dfe6ff;color:#0a0d16;font-weight:500;text-decoration:none}
.gv-open:hover{background:#fff}
.gv-line-acts{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin-top:4px}
.gv-line-acts .gv-open{margin-top:10px}
.gv-line-acts .gv-open+.gv-open{background:none;color:#dfe6ff;box-shadow:inset 0 0 0 1px rgba(223,230,255,.45)}
.gv-line-acts .gv-open+.gv-open:hover{box-shadow:inset 0 0 0 1px #dfe6ff;color:#fff}
.gv-line-acts .gv-act{margin-top:10px}
.gv-reasons li{margin:0 0 6px;line-height:1.45}
.gv-row.line .n{font:400 0.75rem var(--gv-sans);color:var(--gv-warm-ink);max-width:60%;overflow:hidden;text-overflow:ellipsis}
.gv-held li{height:44px}
.gv-hint{position:absolute;left:24px;bottom:16px;margin:0;color:var(--gv-faint);font-size:0.75rem}
.gv-hint b{font-weight:400;color:var(--gv-dim)}
.gv-hint p{margin:0}
.gv-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}
.gv-folder-name{display:block;padding:5px 6px 2px 14px;color:var(--gv-dim);font-size:0.8125rem}
.gv-row.app.in-folder{padding-left:28px}
.gv-tip{position:absolute;pointer-events:none;padding:5px 9px;background:rgba(8,10,18,.94);border:1px solid var(--gv-hair);border-radius:3px;font-size:0.75rem;max-width:320px}
.gv-tip span{color:var(--gv-dim)}
/* A found record's own presses: bookmark it, choose it for a change across apps. */
.gv-hit-acts{display:flex;gap:14px;align-items:center;margin:-2px 0 4px}
.gv-choose{display:inline-flex;gap:4px;align-items:center;color:var(--gv-dim);font-size:0.75rem;cursor:pointer}
.gv-kept-said{margin:6px 0 0;color:#ecd6a8;font-size:0.8125rem;line-height:1.45;overflow-wrap:anywhere}
.gv-kept-said:empty{display:none}
.gv-kept.gv-away{display:none}
/* Apps on this machine: the quiet end of the index. */
.gv-manage{margin-top:26px}
.gv-manage[hidden],.gv-manage [hidden]{display:none}
.gv .gv-act{background:none;border:0;padding:3px 0;cursor:pointer;color:var(--gv-dim);text-decoration:underline;text-decoration-color:rgba(170,185,220,.35);text-underline-offset:3px;font-size:0.75rem;white-space:nowrap}
.gv .gv-act:hover{color:var(--gv-ink);text-decoration-color:currentColor}
.gv .gv-disclose{font-size:0.8125rem;text-decoration:none;padding:4px 0}
.gv-disclose::before{content:"+";display:inline-block;width:1.1em;color:var(--gv-faint)}
.gv-disclose[aria-expanded=true]::before{content:"–"}
.gv-acts{display:flex;gap:12px}
/* With nothing drawn (no WebGL, or before the drawing comes), the page is a page: the index and the detail side by side, in the middle. */
.gv.flat{overflow-y:auto}
.gv.flat .gv-stage,.gv.flat .gv-veil,.gv.flat .gv-hint{display:none}
.gv.flat .gv-top{position:static;margin:22px auto 0;max-width:62rem;padding:0 88px 0 24px}
.gv.flat .gv-bar{position:sticky;inset:0 auto auto}
.gv.flat.barred .gv-detail{top:calc(16px + var(--gv-barred,0px))}
.gv.barred .gv-top{right:24px}
.gv.flat.barred .gv-top{padding-right:24px}
.gv.flat .gv-body{display:flex;gap:28px;align-items:flex-start;max-width:62rem;margin:0 auto;padding:12px 24px 40px}
.gv.flat .gv-index{position:static;flex:1 1 0;width:auto;min-width:0}
.gv.flat .gv-list{overflow:visible}
.gv.flat .gv-detail{position:sticky;top:16px;flex:0 0 330px;width:auto;max-height:none}
@media (max-width:720px){
.gv-veil,.gv-hint{display:none}
.gv-top{top:calc(12px + var(--gv-barred,0px));left:16px;right:96px;gap:12px;flex-wrap:wrap}
.gv-pill{margin-left:0;max-width:100%}
.gv-mark{font-size:0.8125rem}
.gv-crumbs button{max-width:40vw}
.gv-index{top:auto;bottom:0;left:0;right:0;width:auto;max-height:46vh;padding:10px 16px 14px;background:var(--gv-glass);border-top:1px solid var(--gv-hair);backdrop-filter:blur(14px)}
.gv-detail{top:auto;bottom:0;left:0;right:0;width:auto;max-height:54vh;padding:14px 16px 18px;border-radius:0;border-width:1px 0 0}
.gv.chosen:not(.flat) .gv-index{display:none}
.gv.flat .gv-top{margin-top:14px;padding:0 96px 0 16px}
.gv.flat .gv-body{flex-direction:column-reverse;padding:16px 16px 32px;gap:16px}
.gv.flat.searching .gv-body{flex-direction:column}
.gv.flat .gv-index,.gv.flat .gv-detail{position:static;max-height:none;background:none;border:0;padding:0;flex:none;width:100%;backdrop-filter:none}
.gv.flat .gv-detail{padding:14px;border:1px solid var(--gv-hair);background:var(--gv-glass)}
}
@media (prefers-reduced-motion:reduce){.gv *{transition:none!important;animation:none!important}}
`;
