/** Each script's block in Unicode, and the font that draws it. */
const SCRIPTS: [from: number, to: number, font: string][] = [
  [0x0900, 0x097f, "Anek Devanagari"],
  [0x0980, 0x09ff, "Anek Bangla"],
  [0x0a00, 0x0a7f, "Anek Gurmukhi"],
  [0x0a80, 0x0aff, "Anek Gujarati"],
  [0x0b00, 0x0b7f, "Anek Odia"],
  [0x0b80, 0x0bff, "Anek Tamil"],
  [0x0c00, 0x0c7f, "Anek Telugu"],
  [0x0c80, 0x0cff, "Anek Kannada"],
  [0x0d00, 0x0d7f, "Anek Malayalam"],
];
const LATIN = "Anek Latin";
/** Full stops all these scripts share, and the invisible marks that shape letters. They stay with what's before them. */
const SHARED = new Set([0x0964, 0x0965, 0x200c, 0x200d]);

export type Run = { font: string; text: string };

/** Cuts text wherever the script changes, because Android uses one font for each piece of text. */
export function runs(text: string): Run[] {
  const found: Run[] = [];
  for (const letter of text) {
    const code = letter.codePointAt(0) as number;
    const last = found.at(-1);
    const font =
      last && SHARED.has(code) ? last.font : (SCRIPTS.find(([from, to]) => code >= from && code <= to)?.[2] ?? LATIN);
    if (last?.font === font) last.text += letter;
    else found.push({ font, text: letter });
  }
  return found;
}
