import { createContext } from "react";

/**
 * WHERE A HOME'S VIEW THAT STOPPED FALLS BACK TO (Roadmap
 * f-view-budget-fair-to-visitors). A host's view that is the home's body,
 * on an app that declares no home of its own, had nothing to stand in its
 * place, so the host listed every record under a sentence. The face that
 * draws the home provides this: told the view's name and why it stopped,
 * it draws the app's built-in home there instead — the page
 * `?drawn=built-in` shows. Null where no face offers one.
 */
export const HomeFallsBack = createContext<((name: string, reason: string) => void) | null>(null);

/**
 * WHETHER THE HOME IS STILL WAITING FOR A RECORD (Graview HQ
 * feature:f-home-view-draws-on-an-empty-app). On an app with no records a
 * host's home view draws, and a home written as blocks does not: where such a
 * view fails there, the face draws its way in, never the blocks beneath it.
 */
export const HomeWaits = createContext(false);
