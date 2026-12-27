import { useSyncExternalStore } from "react";

export type Settings = {
  /** Replies are only shown, not spoken. */
  muted: boolean;
  /** They've set up their account, or skipped it. */
  welcomed: boolean;
  theme: "device" | "light" | "dark";
};

const KEY = "paisay";
let settings: Settings = { muted: false, welcomed: false, theme: "device" };
try {
  settings = { ...settings, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) };
} catch {
  // Damaged, or storage is off. That only means starting from the usual ones
}

const watching = new Set<() => void>();
function watch(onChange: () => void) {
  watching.add(onChange);
  return () => watching.delete(onChange);
}

/** Kept in this browser, not on the server. */
export const useSettings = () => useSyncExternalStore(watch, () => settings);

export function changeSettings(change: Partial<Settings>) {
  settings = { ...settings, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Still applies for this visit
  }
  colour();
  for (const onChange of watching) onChange();
}

const dark = matchMedia("(prefers-color-scheme: dark)");
/** index.html does this first, before anything is drawn. */
function colour() {
  const theme = settings.theme === "device" ? (dark.matches ? "dark" : "light") : settings.theme;
  document.documentElement.dataset.theme = theme;
  const page = getComputedStyle(document.documentElement).getPropertyValue("--background");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", page);
}
dark.addEventListener("change", colour);
// main.tsx loads the styles first, and the bar at the top of a phone's browser takes its colour from them
requestAnimationFrame(colour);
