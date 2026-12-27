import { useEffect, useRef } from "react";
import { withNames } from "@shared/mentions";

import { Face, type Someone } from "../ui/Face";

type Props = {
  /** Up to the last pause, and what's being said now. */
  before: string;
  now: string;
  /** Shown until the first word. */
  instead: string;
  /** People whose face goes before their name. */
  known: Someone[];
  className: string;
};

/** What we've heard so far, in big letters. */
export function Heard({ before, now, instead, known, className }: Props) {
  const box = useRef<HTMLParagraphElement>(null);
  // Every new word moves it down
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [before, now]);

  return (
    <p ref={box} aria-live="off" className={`overflow-y-auto font-semibold tracking-tight ${className}`}>
      {!before && !now && <span className="text-on-brand-muted">{instead}</span>}
      {before && (
        <span className="text-on-brand-muted">
          <Named text={before} known={known} />{" "}
        </span>
      )}
      <Named text={now} known={known} />
    </p>
  );
}

function Named({ text, known }: { text: string; known: Someone[] }) {
  return withNames(
    text,
    known.map(({ name }) => name),
  ).map(({ text, who }, i) => {
    const person = who && known.find(({ name }) => name === who);
    if (!person) return <span key={i}>{text}</span>;
    return (
      <span key={i} className="whitespace-nowrap">
        <Face person={person} className="mr-[0.2em] inline-block size-[1.05em] animate-land align-[-0.16em]" />
        {text}
      </span>
    );
  });
}
