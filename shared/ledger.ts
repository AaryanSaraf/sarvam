import { useSyncExternalStore } from "react";

let changes = 0;
const watching = new Set<() => void>();

/** Something was saved, undone or paid, so every number on screen has to be fetched again. */
export function ledgerChanged() {
  changes++;
  for (const onChange of watching) onChange();
}

/** Goes up every time it does. */
export function useChanges(): number {
  return useSyncExternalStore(
    (onChange) => {
      watching.add(onChange);
      return () => watching.delete(onChange);
    },
    () => changes,
  );
}
