import type { AnySchema } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { withFocus, withOverview } from "@graview/layout/view";
import { useGraview } from "@graview/react/provider";
import { useContext, useEffect, useRef } from "react";
import { NoticeBoardContext } from "./notices.js";

const door = retryingImport(() => import("./scene-way-back-door.js"));

/**
 * THE SCENE'S WAY BACK (FR-153): what the routed face offers after an act,
 * on the scene — what the act changed, on the app's board of notices, with
 * View and Undo, for `WAY_BACK_MS`; and ⌘Z or Ctrl+Z, heard while the keyboard
 * is in the app (anywhere, on the whole-page Shell). Down in a district a
 * person who moved the wrong record had no way back in reach but opening
 * Activity and finding the turn.
 *
 * What judges and says it is behind a door, fetched once the scene has
 * drawn: nothing in it is needed to draw, and the scene's first load keeps
 * to its budget. What the log held when the scene was drawn is told to it,
 * so an act made before it arrives is still offered back.
 */
export function SceneWayBack() {
  const { store, principal, setView } = useGraview<AnySchema>();
  const board = useContext(NoticeBoardContext);
  const mark = useRef<HTMLSpanElement>(null);
  // Set only as the scene unmounts: a new store, seat or board starts the way back again without taking the offer down.
  const gone = useRef(false);
  useEffect(() => () => void (gone.current = true), []);
  useEffect(() => {
    const seen = store.batches().length;
    const going = door().then((module) => module.sceneWay(store, principal, board, seen, mark.current, (id) => setView((view) => ({ ...withFocus(withOverview(view, false), id), relation: null }))), () => undefined);
    // Gone before it arrived, it stops as it starts; read once the door is in, by when an unmount has said so.
    return () => void going.then((stop) => stop?.(gone.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setView is the provider's own, the same for the scene's life
  }, [store, principal, board]);
  return <span ref={mark} hidden />;
}
