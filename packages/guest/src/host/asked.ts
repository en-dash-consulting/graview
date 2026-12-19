/*
 * WHETHER THE PERSON IS BEING ASKED: while the page puts a change to them
 * (confirming.ts), one thing at a time. Where the page stands — its place,
 * a deck, full screen — is theirs until they answer, so no view moves it
 * meanwhile. A module of its own, so the host's half reads it without the
 * dialog.
 */
let asked = 0;

/** Whether a change stands before the person now. */
export const beingAsked = (): boolean => asked > 0;

/** Say one does, until what this returns is called. */
export function standsAsked(): () => void {
  asked += 1;
  let over = false;
  return () => {
    if (!over) asked -= 1;
    over = true;
  };
}
