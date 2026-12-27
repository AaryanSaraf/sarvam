type Dish = { id: string; name: string };

/** The dishes named in what's being said right now. Only to point them out on the bill while someone is
 * talking, so a miss costs nothing. Who had them is worked out by the server.
 *
 * "Naan" alone means the Butter Naan, unless there's a Garlic Naan as well. */
export function mentioned(said: string, dishes: Dish[]): string[] {
  const spoken = words(said);
  if (!spoken.length) return [];
  const named = dishes.map((dish) => ({ id: dish.id, parts: words(dish.name) }));
  const found = named.filter(({ parts }) => parts.length && parts.every((part) => spoken.some((word) => alike(word, part))));
  for (const word of spoken) {
    const having = named.filter(({ parts }) => parts.some((part) => alike(word, part)));
    const [only] = having;
    // Said in full by someone else's name already: "Butter Naan" isn't also the Butter Chicken
    if (only && having.length === 1 && !found.includes(only)) found.push(only);
  }
  return dishes.filter(({ id }) => found.some((one) => one.id === id)).map(({ id }) => id);
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{M}]+/u)
    .filter((word) => word.length > 2);
}

/** Close enough for "biriyani" and "biryani", or "cokes" and "coke". */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (longest < 4 || Math.abs(a.length - b.length) > 2) return false;
  return distance(a, b) <= (longest < 7 ? 1 : 2);
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] ?? 0;
}

export type Piece = { text: string; who?: string };

/** What was said, cut up so a friend's face can go before their name: "Rahul-உம்" is Rahul. */
export function withNames(said: string, names: string[]): Piece[] {
  const known = [...names].filter((name) => name.length > 1).sort((a, b) => b.length - a.length);
  if (!known.length) return said ? [{ text: said }] : [];
  const pattern = new RegExp(`(^|[^\\p{L}\\p{M}])(${known.map(escaped).join("|")})(?![\\p{Script=Latin}])`, "giu");
  const pieces: Piece[] = [];
  let at = 0;
  for (const match of said.matchAll(pattern)) {
    const begins = match.index + (match[1]?.length ?? 0);
    // With whatever hangs on to the name, up to the next space
    const ends = begins + (said.slice(begins + (match[2]?.length ?? 0)).match(/^\S*/)?.[0].length ?? 0) + (match[2]?.length ?? 0);
    if (begins < at) continue;
    if (begins > at) pieces.push({ text: said.slice(at, begins) });
    const who = known.find((name) => name.toLowerCase() === match[2]?.toLowerCase());
    pieces.push({ text: said.slice(begins, ends), who });
    at = ends;
  }
  if (at < said.length) pieces.push({ text: said.slice(at) });
  return pieces;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
