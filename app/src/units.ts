/** Shares of an item are exact fractions, sent as "2" or "1/3". Nothing here deals with money. */
type Fraction = readonly [top: number, bottom: number];

export type Had = Record<string, string>;

function read(text: string): Fraction {
  const [top = "0", bottom = "1"] = text.split("/");
  return [Number(top), Number(bottom)];
}

function write([top, bottom]: Fraction): string {
  const shared = divisor(top, bottom);
  return bottom === shared ? String(top / shared) : `${top / shared}/${bottom / shared}`;
}

function divisor(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : divisor(b, a % b);
}

function sum(had: Had): Fraction {
  let [top, bottom]: Fraction = [0, 1];
  for (const units of Object.values(had)) {
    const [t, b] = read(units);
    [top, bottom] = read(write([top * b + t * bottom, bottom * b]));
  }
  return [top, bottom];
}

const glyphs: Record<string, string> = {
  "1/2": "½",
  "1/3": "⅓",
  "2/3": "⅔",
  "1/4": "¼",
  "3/4": "¾",
  "1/5": "⅕",
  "2/5": "⅖",
  "3/5": "⅗",
  "4/5": "⅘",
  "1/6": "⅙",
  "5/6": "⅚",
  "1/8": "⅛",
  "3/8": "⅜",
  "5/8": "⅝",
  "7/8": "⅞",
};

/** "3/2" as 1½. Fractions nobody would say, like 333/1000, come out as 0.33. */
export function show(units: string): string {
  const [top, bottom] = read(units);
  const whole = Math.floor(top / bottom);
  const part = write([top - whole * bottom, bottom]);
  if (part === "0") return String(whole);
  if (bottom > 12) return (top / bottom).toFixed(2);
  const glyph = glyphs[part];
  if (glyph) return whole ? `${whole}${glyph}` : glyph;
  return whole ? `${whole} ${part}` : part;
}

export function isMoreThanOne(units: string): boolean {
  const [top, bottom] = read(units);
  return top > bottom;
}

/** How many haven't been given out, below zero when too many have. */
export function left(had: Had, quantity: number): string {
  const [top, bottom] = sum(had);
  return write([quantity * bottom - top, bottom]);
}

export function shareEqually(people: string[], quantity: number): Had {
  return Object.fromEntries(people.map((who) => [who, write([quantity, people.length])]));
}

/** One more or one fewer for someone.
 *
 * Of several, that's a whole one: 1½ goes up to 2 and down to 1. A single plate is always all
 * given out, so there it's a bigger or smaller helping, and everyone's portion changes. */
export function step(had: Had, who: string, by: 1 | -1, quantity: number): Had {
  if (quantity > 1) {
    const [top, bottom] = read(had[who] ?? "0");
    const next = by > 0 ? Math.floor(top / bottom) + 1 : Math.ceil(top / bottom) - 1;
    return without(had, who, next > 0 ? String(next) : undefined);
  }
  const helpings = toHelpings(had);
  helpings[who] = Math.max((helpings[who] ?? 0) + by, 0);
  const all = Object.values(helpings).reduce((a, b) => a + b, 0);
  return Object.fromEntries(
    Object.entries(helpings)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => [id, write([count, all])]),
  );
}

/** Someone turns out not to have had it. If they'd shared one plate, the others had their portion. */
export function takeOff(had: Had, who: string, quantity: number): Had {
  const others = without(had, who, undefined);
  if (quantity > 1 || !had[who] || !Object.keys(others).length) return others;
  const [all, allBottom] = sum(had);
  const [rest, restBottom] = sum(others);
  return Object.fromEntries(
    Object.entries(others).map(([id, units]) => {
      const [top, bottom] = read(units);
      return [id, write([top * all * restBottom, bottom * allBottom * rest])];
    }),
  );
}

/** ⅓ and ⅔ are one helping and two. */
function toHelpings(had: Had): Record<string, number> {
  const parts = Object.entries(had).map(([who, units]) => [who, read(units)] as const);
  const bottom = parts.reduce((all, [, [, b]]) => (all * b) / divisor(all, b), 1);
  const counts = parts.map(([who, [t, b]]) => [who, (t * bottom) / b] as const);
  const shared = counts.reduce((all, [, count]) => divisor(all, count), 0) || 1;
  return Object.fromEntries(counts.map(([who, count]) => [who, count / shared]));
}

function without(had: Had, who: string, units: string | undefined): Had {
  const { [who]: _, ...others } = had;
  return units ? { ...others, [who]: units } : others;
}
