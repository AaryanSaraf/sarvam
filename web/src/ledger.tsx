import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useChanges } from "@shared/ledger";
import { getHome, type Home, inWords, Problem } from "@shared/server";

/** Something from the server, fetched again whenever the ledger changes or they come back to this tab.
 * `key` is what it's about: another one starts from nothing. */
export function useLoaded<T>(key: string, load: () => Promise<T>) {
  const changes = useChanges();
  const [loaded, setLoaded] = useState<{ key: string; value?: T; problem: string; missing?: boolean }>({ key, problem: "" });
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const value = await latest.current();
      if (mine === turn.current) setLoaded({ key, value, problem: "" });
    } catch (error) {
      if (mine !== turn.current) return;
      const missing = error instanceof Problem && (error.status === 404 || error.status === 422);
      setLoaded((last) => ({ key, value: last.key === key && !missing ? last.value : undefined, problem: inWords(error), missing }));
    }
  }, [key]);
  useEffect(() => {
    reload();
  }, [changes, reload]);
  useEffect(() => {
    const onReturn = () => !document.hidden && reload();
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      turn.current++;
    };
  }, [reload]);

  const { value, problem, missing = false } = loaded.key === key ? loaded : { problem: "" };
  return { value, problem, missing, reload };
}

const HomeContext = createContext<Home | undefined>(undefined);

/** Home's numbers, which most of the pages need. It's also the first thing asked of the server, on its
 * own, because that's what makes a new visitor's ledger and there should only be one. */
export function HomeProvider({ children, waiting }: { children: ReactNode; waiting: (problem: string, retry: () => void) => ReactNode }) {
  const { value, problem, reload } = useLoaded("home", getHome);
  if (!value) return waiting(problem, reload);
  return <HomeContext value={value}>{children}</HomeContext>;
}

export function useHome(): Home {
  const home = useContext(HomeContext);
  if (!home) throw new Error("useHome goes inside HomeProvider");
  return home;
}

/** The person themself, for drawing their face. */
export function useMe() {
  const { me } = useHome();
  return { id: "me", name: me.name ?? "You", face: me.face };
}
