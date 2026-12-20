import { holdsBack, whenFilled } from "@graview/core";
import { useEffect, useState } from "react";

/*
 * WHAT SEARCHES THE TEXT WAITS FOR ALL OF IT (Graview HQ
 * feature:f-page-keeps-its-copy): where the host sent long text as its
 * first words, a search with words in it asks for the rest of every
 * record's at once, and says it is still reading until it arrives. The
 * store tells whatever drew the hits when it does, so they are found again.
 */
export function useWholeTextFor(store: object, asked: string): boolean {
  const searching = asked.trim().length > 0;
  const [reading, setReading] = useState(() => searching && holdsBack(store));
  useEffect(() => {
    if (!searching || !holdsBack(store)) {
      setReading(false);
      return undefined;
    }
    let gone = false;
    setReading(true);
    void whenFilled(store).then(() => !gone && setReading(false));
    return () => {
      gone = true;
    };
  }, [store, searching]);
  return reading;
}
