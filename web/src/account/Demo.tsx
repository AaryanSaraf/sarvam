import { useEffect, useRef, useState } from "react";
import { rupees } from "@shared/money";

import { Face, Faces } from "../ui/Face";
import { Edge } from "../voice/Edge";

const you = { id: "me", name: "You", face: "crop", colour: 1 } as const;
const rahul = { id: "p2", name: "Rahul", face: "beard", colour: 2 } as const;
const priya = { id: "p3", name: "Priya", face: "long", colour: 3 } as const;

const sentence = "Paneer सबने share किया, lassi Priya की थी, naan Rahul ने खाए".split(" ");
/** Each line's people land once that many words are said. */
const lines = [
  { name: "Paneer Tikka", amount: 360_00, after: 4, people: [you, rahul, priya] },
  { name: "2 Butter Naan", amount: 120_00, after: 12, people: [rahul] },
  { name: "Sweet Lassi", amount: 90_00, after: 8, people: [priya] },
];
const shares = [
  { person: you, amount: 120_00 },
  { person: rahul, amount: 240_00 },
  { person: priya, amount: 210_00 },
];

const FIRST_WORD = 900;
const NEXT_WORD = 260;

/** What talking to PaiSay does, played once: a sentence, and the bill splitting itself as it's said. */
export function Demo() {
  const [said, setSaid] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? sentence.length : 0));
  const level = useRef(0);
  const isTalking = said > 0 && said < sentence.length;
  const isOver = said === sentence.length;

  useEffect(() => {
    if (said === sentence.length) return;
    const timer = setTimeout(() => setSaid(said + 1), said ? NEXT_WORD : FIRST_WORD);
    return () => clearTimeout(timer);
  }, [said]);
  useEffect(() => {
    if (!isTalking) return;
    // A voice goes up and down within a word too
    const timer = setInterval(() => (level.current = 0.25 + Math.random() * 0.6), 90);
    return () => clearInterval(timer);
  }, [isTalking]);

  return (
    <section aria-label="An example" className="relative flex min-w-0 flex-col justify-center bg-brand px-10 py-12 text-on-brand xl:px-20">
      <Edge side="left" level={level} whose="you" moving={isTalking} />
      <div className="mx-auto w-full max-w-lg">
        <h1 className="text-[2.5rem]/12 font-bold tracking-tight text-balance">Split a bill by saying who had what</h1>
        <p className="mt-6 text-[1.4375rem]/8 font-medium text-pretty">
          <span className={said ? "" : "opacity-0"}>“</span>
          {sentence.map((word, i) => (
            <span key={i} className={i < said ? "" : "opacity-0"}>
              {word}
              {i < sentence.length - 1 ? " " : "”"}
            </span>
          ))}
        </p>
        <div className="mt-7 rounded-paper bg-sheet px-5 pt-1.5 pb-5 text-text shadow-paper">
          <ul>
            {lines.map(({ name, amount, after, people }) => (
              <li key={name} className="flex min-h-14.5 items-center gap-2.5 border-b border-dashed border-tear">
                <span className="min-w-0 flex-1 text-lg/6 font-semibold">
                  <span className={said >= after && !isOver && said < after + 4 ? "marked" : ""}>{name}</span>
                </span>
                {said >= after && <Faces people={people} />}
                <span className="min-w-14 text-right text-lg/6 font-semibold tabular-nums">{rupees(amount)}</span>
              </li>
            ))}
          </ul>
          <ul className={`flex justify-between pt-4 transition-opacity duration-300 ${isOver ? "" : "opacity-0"}`}>
            {shares.map(({ person, amount }) => (
              <li key={person.id} className="flex items-center gap-2.5">
                <Face person={person} className="size-10" />
                <span>
                  <span className="block text-[0.9375rem]/5 text-muted">{person.name}</span>
                  <span className="amount block">{rupees(amount)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
