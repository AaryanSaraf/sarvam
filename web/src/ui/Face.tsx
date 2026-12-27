import { type ReactNode, useId } from "react";
import { called } from "@shared/names";
import type { FaceName } from "@shared/server";

export type Someone = { id: string; name: string; face?: FaceName | null; colour?: number | null };

const COLOURS = 8;

/** A person, as the portrait picked for them or their initial. Their name has to be nearby. */
export function Face({ person, className = "size-10" }: { person: Someone; className?: string }) {
  const clip = useId();
  const own = (((person.colour ?? (person.id === "me" ? 1 : 2)) - 1) % COLOURS) + 1;
  const deep = `var(--friend-${own}-deep)`;
  return (
    <svg viewBox="0 0 64 64" className={`block shrink-0 ${className}`} aria-hidden="true">
      <clipPath id={clip}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill={`var(--friend-${own})`} />
        {person.face ? (
          portraits[person.face](deep)
        ) : (
          <text x="32" y="44" textAnchor="middle" fontSize="32" fontWeight="700" fill={deep}>
            {[...called(person)][0]?.toUpperCase()}
          </text>
        )}
      </g>
    </svg>
  );
}

const HAIR = "var(--hair)";

function Clothes({ colour }: { colour: string }) {
  return <path d="M7 66c1-13 11-19 25-19s24 6 25 19z" fill={colour} />;
}

function Head({ skin }: { skin: 1 | 2 | 3 | 4 }) {
  const tone = `var(--skin-${skin})`;
  return (
    <>
      <rect x="26.5" y="36" width="11" height="14" rx="5.5" fill={`var(--skin-${skin}-shade)`} />
      <circle cx="20.4" cy="30.5" r="2.6" fill={tone} />
      <circle cx="43.6" cy="30.5" r="2.6" fill={tone} />
      <path d="M20.5 25c0-8 5-12.5 11.5-12.5S43.5 17 43.5 25v5c0 8-5.5 13-11.5 13s-11.5-5-11.5-13z" fill={tone} />
    </>
  );
}

function Eyes() {
  return (
    <g fill={HAIR}>
      <circle cx="27.2" cy="29.5" r="1.45" />
      <circle cx="36.8" cy="29.5" r="1.45" />
    </g>
  );
}

function Smile() {
  return <path d="M28.3 35.3c1.9 2 5.5 2 7.4 0" fill="none" stroke={HAIR} strokeWidth="1.5" strokeLinecap="round" />;
}

/** Our own drawings. The clothes take the person's colour. */
const portraits: Record<FaceName, (clothes: string) => ReactNode> = {
  crop: (clothes) => (
    <>
      <Clothes colour={clothes} />
      <Head skin={3} />
      <path
        d="M19 28c-2-11 4-18 13.5-18S47 16 45 28c-1-4-2.5-6.5-4-8-5 1.5-12 1-15-1.5-3 1.5-5.5 5-7 9.5z"
        fill={HAIR}
      />
      <Eyes />
      <Smile />
    </>
  ),
  beard: (clothes) => (
    <>
      <Clothes colour={clothes} />
      <path d="M27 47l5 6 5-6" fill="none" stroke="var(--sheet)" strokeWidth="2.5" strokeLinejoin="round" />
      <Head skin={1} />
      <path
        d="M20.5 29c0 9 4 15.5 11.5 15.5S43.5 38 43.5 29c-1.5 3-3 4-5 4.2-2-1.2-11-1.2-13 0-2-.2-3.5-1.2-5-4.2z"
        fill={HAIR}
      />
      <path
        d="M19.2 28c-1.2-10 3.3-17.5 12.8-17.5S46 18 44.8 28c-.8-3-1.6-5-3-6.5-4 .5-15.6.5-19.6 0-1.4 1.5-2.2 3.5-3 6.5z"
        fill={HAIR}
      />
      <path d="M28.8 37c1.5 1.2 4.9 1.2 6.4 0" fill="none" stroke="var(--sheet)" strokeWidth="1.7" strokeLinecap="round" />
      <Eyes />
    </>
  ),
  long: (clothes) => (
    <>
      <path d="M32 9c-11 0-15.5 8-15.5 18 0 9-2 15-4 21h39c-2-6-4-12-4-21 0-10-4.5-18-15.5-18z" fill={HAIR} />
      <Clothes colour={clothes} />
      <Head skin={2} />
      <path
        d="M32 12.5c-8 .5-12 6-12.3 16.5 5-2.5 10-8 12.3-14 2.3 6 7.3 11.5 12.3 14C44 18.5 40 13 32 12.5z"
        fill={HAIR}
      />
      <g fill="var(--brand)">
        <circle cx="20.3" cy="35" r="1.6" />
        <circle cx="43.7" cy="35" r="1.6" />
      </g>
      <Eyes />
      <Smile />
    </>
  ),
  curls: (clothes) => (
    <>
      <Clothes colour={clothes} />
      <Head skin={4} />
      <g fill={HAIR}>
        <circle cx="21.5" cy="21" r="5" />
        <circle cx="25.5" cy="14.5" r="5.5" />
        <circle cx="33" cy="12" r="6" />
        <circle cx="40" cy="15.5" r="5.3" />
        <circle cx="43" cy="22" r="4.5" />
        <circle cx="32" cy="17" r="5" />
      </g>
      <g fill="none" stroke={HAIR} strokeWidth="1.5">
        <circle cx="27" cy="29.5" r="4" />
        <circle cx="37" cy="29.5" r="4" />
        <path d="M31 29.2h2" />
      </g>
      <Eyes />
      <Smile />
    </>
  ),
  bun: (clothes) => (
    <>
      <circle cx="32" cy="9" r="6" fill={HAIR} />
      <Clothes colour={clothes} />
      <Head skin={1} />
      <path
        d="M19.3 29c-1-11 4-17.5 12.7-17.5S45.7 18 44.7 29c-1.7-6-6-9.5-12.7-9.5S21 23 19.3 29z"
        fill={HAIR}
      />
      <Eyes />
      <Smile />
    </>
  ),
};

/** The first few of them, overlapping, and how many more there are. `ring` is what's behind them. */
export function Faces({
  people,
  most = 4,
  className = "size-7.5",
  ring = "ring-sheet",
  after = 0,
}: {
  people: Someone[];
  most?: number;
  className?: string;
  ring?: string;
  /** Milliseconds until the first one lands. */
  after?: number;
}) {
  const shown = people.length > most ? people.slice(0, most - 1) : people;
  return (
    <span className="flex shrink-0" aria-hidden="true">
      {shown.map((person, i) => (
        <span key={person.id} className={`animate-land rounded-full ring-2 ${ring} ${i ? "-ml-2" : ""}`} style={{ animationDelay: `${after + i * 60}ms` }}>
          <Face person={person} className={className} />
        </span>
      ))}
      {people.length > shown.length && (
        <span className={`z-1 -ml-2 flex items-center justify-center rounded-full bg-raised pt-0.5 text-sm font-bold text-text ring-2 ${ring} ${className}`}>
          +{people.length - shown.length}
        </span>
      )}
    </span>
  );
}
