import { inTheme } from "./theme";

/** The colours in PLAN.md, under Design. Components use these names, never raw colours. */
export const color = inTheme({
  light: {
    background: "#faf7f0",
    sheet: "#ffffff",
    raised: "#f0ebe0",
    line: "#e4ddcf",
    /** Dashed lines on anything that's a bill */
    tear: "#cfc6b4",

    text: "#17140f",
    muted: "#6a6256",

    /** You: your voice, the mic, the main button, the highlighter on a dish */
    brand: "#f0b429",
    /** Behind the name of whatever just changed */
    highlight: "#f0b429",
    onBrand: "#12100d",
    onBrandMuted: "#4a3807",

    /** PaiSay: its voice, and the camera */
    voice: "#12100d",
    voiceRaised: "#2c2822",
    onVoice: "#f3ede1",
    onVoiceMuted: "#b3aa9b",

    moneyIn: "#0f7a45",
    moneyOwed: "#bf3128",
    /** Behind something that covers the screen */
    scrim: "rgba(23, 20, 15, 0.28)",
  },
  dark: {
    background: "#16120d",
    sheet: "#231d16",
    raised: "#322b21",
    line: "#3d3529",
    tear: "#5c513f",

    text: "#f5eee1",
    muted: "#b8ad9b",

    brand: "#f0b429",
    highlight: "#6e510d",
    onBrand: "#12100d",
    onBrandMuted: "#4a3807",

    // Lighter than the page, where black would vanish
    voice: "#2d261b",
    voiceRaised: "#443a2c",
    onVoice: "#f7f0e4",
    onVoiceMuted: "#c2b7a4",

    moneyIn: "#74d39c",
    moneyOwed: "#ff9a8c",
    scrim: "rgba(0, 0, 0, 0.55)",
  },
});

/** Everyone gets a colour, and it stays theirs. The deep one is for their initial and clothes. */
export const friends = [
  { light: "#ffd97a", deep: "#17140f" },
  { light: "#a9ccf7", deep: "#1b4b98" },
  { light: "#f8bcd2", deep: "#991c59" },
  { light: "#a5dfc6", deep: "#0b5e40" },
  { light: "#d2c6fa", deep: "#5136b6" },
  { light: "#fbc9a4", deep: "#8f3909" },
  { light: "#b5e0e6", deep: "#10606c" },
  { light: "#dcd8a0", deep: "#58570f" },
] as const;

/** For the portraits */
export const skin = {
  1: { tone: "#dba578", shade: "#c08a5e" },
  2: { tone: "#c98a5b", shade: "#ad7146" },
  3: { tone: "#b87547", shade: "#a0633a" },
  4: { tone: "#a9683d", shade: "#8c5330" },
} as const;

export const hair = "#1d1712";

/** A group is drawn as a khata: a shopkeeper's cloth-bound ledger. */
export const khata = {
  red: { cover: "#b3261e", spine: "#8c1a14", stitch: "#f6cfc9" },
  blue: { cover: "#28478f", spine: "#1b336b", stitch: "#c9d8f6" },
  green: { cover: "#1c6b4c", spine: "#124c35", stitch: "#c3e6d6" },
  pages: "#efe6d2",
  label: "#fffdf6",
  ink: "#17140f",
  onCover: "#ffffff",
} as const;

/** What the money went on */
export const tint = inTheme({
  light: {
    stay: { behind: "#e6defb", icon: "#4a30a8" },
    travel: { behind: "#d9e8fb", icon: "#16447f" },
    bike: { behind: "#d9e8fb", icon: "#16447f" },
    food: { behind: "#fde3c4", icon: "#8a4100" },
    groceries: { behind: "#d2eee1", icon: "#0b5438" },
    fuel: { behind: "#d2eee1", icon: "#0b5438" },
    bills: { behind: "#fbe7a9", icon: "#5f4700" },
    shopping: { behind: "#fbd9e6", icon: "#8a1650" },
    fun: { behind: "#fbd9e6", icon: "#8a1650" },
    other: { behind: "#f0ebe0", icon: "#6a6256" },
  },
  dark: {
    stay: { behind: "#3a2d6e", icon: "#d9cdfb" },
    travel: { behind: "#1f3d63", icon: "#c5dcf8" },
    bike: { behind: "#1f3d63", icon: "#c5dcf8" },
    food: { behind: "#5f3410", icon: "#fbd3a6" },
    groceries: { behind: "#17462f", icon: "#bfe8d3" },
    fuel: { behind: "#17462f", icon: "#bfe8d3" },
    bills: { behind: "#54430f", icon: "#f7dd8c" },
    shopping: { behind: "#5e2140", icon: "#f8c6da" },
    fun: { behind: "#5e2140", icon: "#f8c6da" },
    other: { behind: "#322b21", icon: "#b8ad9b" },
  },
});

/** Soft shadows, the same as on the canvas */
export const shadow = inTheme({
  light: {
    button: "0 1px 2px rgba(23, 20, 15, 0.10), 0 4px 12px rgba(23, 20, 15, 0.06)",
    paper: "0 1px 2px rgba(23, 20, 15, 0.08), 0 10px 30px rgba(23, 20, 15, 0.07)",
  },
  dark: {
    button: "0 1px 2px rgba(0, 0, 0, 0.35)",
    paper: "0 1px 2px rgba(0, 0, 0, 0.35), 0 10px 30px rgba(0, 0, 0, 0.25)",
  },
});
