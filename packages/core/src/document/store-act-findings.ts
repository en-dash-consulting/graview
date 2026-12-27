import type { GraviewDocument } from "./schema.js";
import { error, warning, type Finding } from "./findings.js";
import { isStoreActName, storeActRename, storeActTaken, talkMayCome } from "../store-act-names.js";
import { MESSAGE_KIND } from "../rooms/shape.js";

/**
 * A DOCUMENT'S ACT UNDER A NAME A STORE OR A ROOM ANSWERS FOR ITSELF
 * (Graview HQ feature:f-refuse-shadowing-store-acts, `store-act-names.ts`):
 * refused where the change gains it over the version it follows
 * (`CompileOptions.previous`), and warned where the document already held
 * it, or no version before it is known, so a document kept with one still
 * compiles and loads. An edit refuses it as it is added (`edit.ts`).
 */
export function storeActFindings(document: GraviewDocument, previous?: GraviewDocument): Finding[] {
  const talk = talkMayCome(Object.keys((document as { readonly rooms?: object }).rooms ?? {}).length > 0, Object.hasOwn(document.kinds, MESSAGE_KIND));
  const out: Finding[] = [];
  for (const act of Object.keys(document.acts ?? {})) {
    if (!isStoreActName(act, talk)) continue;
    const gained = previous !== undefined && !Object.hasOwn(previous.acts ?? {}, act);
    const said = `the act "${act}" is ${storeActTaken(act)}${gained ? "" : "; a document that holds it still loads, with its own act"}`;
    out.push(gained ? error("store-act-taken", `acts.${act}`, said, storeActRename(act)) : warning("store-act-taken", `acts.${act}`, said, storeActRename(act)));
  }
  return out;
}
