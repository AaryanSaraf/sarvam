import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useScreen } from "./nav";
import { getHome, type Home, inWords, type Me, Problem } from "./server";

let changes = 0;
const watching = new Set<() => void>();

/** Something was saved, undone or paid, so every number on screen has to be fetched again. */
export function ledgerChanged() {
  changes++;
  for (const onChange of watching) onChange();
}

function useChanges(): number {
  return useSyncExternalStore(
    (onChange) => {
      watching.add(onChange);
      return () => watching.delete(onChange);
    },
    () => changes,
  );
}

/** Something from the server, fetched again whenever they come back to this screen or the ledger changes. */
export function useLoaded<T>(load: () => Promise<T>) {
  const { isTop } = useScreen();
  const changes = useChanges();
  const [value, setValue] = useState<T>();
  const [problem, setProblem] = useState("");
  const [missing, setMissing] = useState(false);
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const loaded = await latest.current();
      if (mine !== turn.current) return;
      setValue(loaded);
      setProblem("");
    } catch (error) {
      if (mine !== turn.current) return;
      setMissing(error instanceof Problem && error.status === 404);
      setProblem(inWords(error));
    }
  }, []);
  useEffect(() => {
    if (isTop) reload();
  }, [isTop, changes, reload]);
  return { value, problem, missing, reload };
}

let me: Me = { name: null, face: null, upi_id: null };
export async function loadHome(): Promise<Home> {
  const home = await getHome();
  me = home.me;
  return home;
}
/** The person themself, as Home last had them, for drawing their face. */
export const whoAmI = () => ({ id: "me", name: me.name ?? "You", face: me.face });

/** Runs something and says what went wrong, or "". */
export async function attempt(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return "";
  } catch (error) {
    return inWords(error);
  }
}
