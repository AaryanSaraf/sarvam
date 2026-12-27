import { useSyncExternalStore } from "react";
import { Appearance, type ImageStyle, StyleSheet, type TextStyle, type ViewStyle } from "react-native";

import { settingsNow, watchSettings } from "./settings";

export type Theme = "light" | "dark";

/** What they chose, or else what the phone has. */
function chosen(): Theme {
  const { theme } = settingsNow();
  if (theme !== "phone") return theme;
  return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

let now = chosen();
const watching = new Set<() => void>();

function look() {
  const next = chosen();
  if (next === now) return;
  now = next;
  for (const onChange of watching) onChange();
}
Appearance.addChangeListener(look);
watchSettings(look);

export const themeNow = () => now;

/** Only App needs this to change every colour, because everything is drawn again from there. */
export function useTheme(): Theme {
  return useSyncExternalStore((onChange) => {
    watching.add(onChange);
    return () => watching.delete(onChange);
  }, themeNow);
}

/** Reads as the values of the theme on screen. So read it inside a component or `themed`, and never keep one. */
export function inTheme<T extends object>(values: Record<Theme, T>): T {
  const live = {} as T;
  for (const key of Object.keys(values.light) as (keyof T)[]) {
    Object.defineProperty(live, key, { enumerable: true, get: () => values[now][key] });
  }
  return live;
}

/** StyleSheet.create for styles with colours in them. They're made once for each theme. */
export function themed<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(make: () => T): T {
  const made: Partial<Record<Theme, T>> = {};
  return new Proxy({} as T, {
    get: (_, name) => (made[now] ??= StyleSheet.create(make()))[name as keyof T],
  });
}
