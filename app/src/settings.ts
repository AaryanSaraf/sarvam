import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

type Settings = {
  /** Replies are only shown, not spoken. */
  muted: boolean;
  /** They've set up their account, or skipped it. */
  welcomed: boolean;
  theme: "phone" | "light" | "dark";
};

const file = () => new File(Paths.document, "settings.json");
let settings: Settings = { muted: false, welcomed: false, theme: "phone" };
try {
  if (file().exists) settings = { ...settings, ...(JSON.parse(file().textSync()) as Partial<Settings>) };
} catch {
  // A damaged file only means starting from the usual ones
}

const watching = new Set<() => void>();

export const settingsNow = () => settings;

export function watchSettings(onChange: () => void) {
  watching.add(onChange);
  return () => watching.delete(onChange);
}

/** Kept on this phone, not on the server. */
export const useSettings = () => useSyncExternalStore(watchSettings, settingsNow);

export function changeSettings(change: Partial<Settings>) {
  settings = { ...settings, ...change };
  for (const onChange of watching) onChange();
  // If it can't be written, it still applies until the app closes
  save(JSON.stringify(settings)).catch(() => undefined);
}

async function save(text: string) {
  await file().write(text);
}
