import { useState } from "react";

type Theme = "light" | "dark";
const key = "paisay-theme";

// Storage can be blocked, and then the theme only lasts until the page closes.
function stored(): Theme | undefined {
  try {
    const value = localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : undefined;
  } catch {
    return undefined;
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const background = getComputedStyle(document.body).backgroundColor;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", background);
}

/** Call before the first render, so the page doesn't start in the wrong theme. */
export function restoreTheme() {
  const theme = stored();
  if (theme) apply(theme);
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(
    () => stored() ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"),
  );
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    apply(next);
    setTheme(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Still applied for this visit
    }
  }
  return [theme, toggle];
}
