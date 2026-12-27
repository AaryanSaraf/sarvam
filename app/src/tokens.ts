/** The colours in PLAN.md, under Design. Components use these names, never raw colours. */
export const color = {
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

  hair: "#1d1712",
};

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

/** A group is drawn as a khata: a shopkeeper's cloth-bound ledger. */
export const khata = {
  red: { cover: "#b3261e", spine: "#8c1a14", stitch: "#f6cfc9" },
  blue: { cover: "#28478f", spine: "#1b336b", stitch: "#c9d8f6" },
  green: { cover: "#1c6b4c", spine: "#124c35", stitch: "#c3e6d6" },
  pages: "#efe6d2",
  label: "#fffdf6",
  onCover: "#ffffff",
} as const;

/** What the money went on */
export const tint = {
  stay: { light: "#e6defb", deep: "#4a30a8" },
  travel: { light: "#d9e8fb", deep: "#16447f" },
  bike: { light: "#d9e8fb", deep: "#16447f" },
  food: { light: "#fde3c4", deep: "#8a4100" },
  groceries: { light: "#d2eee1", deep: "#0b5438" },
  fuel: { light: "#d2eee1", deep: "#0b5438" },
  bills: { light: "#fbe7a9", deep: "#5f4700" },
  shopping: { light: "#fbd9e6", deep: "#8a1650" },
  fun: { light: "#fbd9e6", deep: "#8a1650" },
  other: { light: "#f0ebe0", deep: "#6a6256" },
} as const;

/** Soft shadows, the same as on the canvas */
export const shadow = {
  button: "0 1px 2px rgba(23, 20, 15, 0.10), 0 4px 12px rgba(23, 20, 15, 0.06)",
  paper: "0 1px 2px rgba(23, 20, 15, 0.08), 0 10px 30px rgba(23, 20, 15, 0.07)",
};
