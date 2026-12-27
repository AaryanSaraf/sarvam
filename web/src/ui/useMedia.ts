import { useSyncExternalStore } from "react";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => matchMedia(query).matches,
  );
}

/* The same as in styles/index.css, for when the layout needs different things and not only different sizes. */
export const useIsWide = () => useMedia("(min-width: 64rem) and (min-height: 30.01rem)");
export const useIsBeside = () => useMedia("((min-width: 64rem) and (min-height: 30.01rem)) or ((min-width: 35rem) and (max-height: 30rem))");
