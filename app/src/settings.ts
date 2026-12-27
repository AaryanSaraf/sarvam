import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

type Settings = {
  /** Replies are only shown, not spoken. */
  muted: boolean;
  /** They've set up their account, or skipped it. */
  welcomed: boolean;
};

const file = () => new File(Paths.document, "settings.json");
let settings: Settings = { muted: false, welcomed: false };
try {
  if (file().exists) settings = { ...settings, ...(JSON.parse(file().textSync()) as Partial<Settings>) };
} catch {
  // A damaged file only means starting from the usual ones
}

const watching = new Set<() => void>();

export const settingsNow = () => settings;

/** Kept on this phone, not on the server. */
export function useSettings(): Settings {
  return useSyncExternalStore(
    (onChange) => {
      watching.add(onChange);
      return () => watching.delete(onChange);
    },
    () => settings,
  );
}

export function changeSettings(change: Partial<Settings>) {
  settings = { ...settings, ...change };
  for (const onChange of watching) onChange();
  // If it can't be written, it still applies until the app closes
  save(JSON.stringify(settings)).catch(() => undefined);
}

async function save(text: string) {
  await file().write(text);
}
