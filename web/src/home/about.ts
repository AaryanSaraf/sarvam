import { createContext, useContext, useLayoutEffect } from "react";

import type { Someone } from "../ui/Face";

/** What the microphone is about on the page that's open. */
export type About = {
  /** The group on screen, which is what they mean unless they say otherwise. */
  group?: string;
  known: Someone[];
  examples: string[];
  /** An example inside the box for typing. */
  example: string;
  /** Somebody else's group, where nothing can be added. */
  isQuiet?: boolean;
};
export type LedgerTools = {
  tell: (about: About) => void;
  /** Sends someone a payment link. */
  remind: (friend: string, group?: string) => Promise<void>;
};

export const LedgerContext = createContext<LedgerTools | undefined>(undefined);
function useLedger(): LedgerTools {
  const ledger = useContext(LedgerContext);
  if (!ledger) throw new Error("This goes inside Ledger");
  return ledger;
}
export const useRemind = () => useLedger().remind;

/** For each page to say what can be said on it. */
export function useAbout(about: About) {
  const { tell } = useLedger();
  const now = JSON.stringify(about);
  useLayoutEffect(() => tell(JSON.parse(now) as About), [tell, now]);
}
