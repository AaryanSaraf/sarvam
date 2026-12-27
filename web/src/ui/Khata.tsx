import type { Cover } from "@shared/server";

/** A group, drawn as the cloth-bound ledger a shopkeeper keeps. Without its name it's a small one, for a list. */
export function Khata({ name, cover, className = "" }: { name?: string; cover: Cover; className?: string }) {
  const stitch = `var(--khata-${cover}-stitch)`;
  return (
    <span className={`@container relative block shrink-0 ${className}`} aria-hidden="true">
      <svg viewBox="0 0 165 191" className="block w-full">
        <path d="M12 6h143a6 6 0 0 1 6 6v171a6 6 0 0 1-6 6H12z" fill="var(--khata-pages)" />
        <path d="M12 2h139a7 7 0 0 1 7 7v170a7 7 0 0 1-7 7H12A10 10 0 0 1 2 176V12A10 10 0 0 1 12 2z" fill={`var(--khata-${cover})`} />
        <path d="M12 2h10v184H12A10 10 0 0 1 2 176V12A10 10 0 0 1 12 2z" fill={`var(--khata-${cover}-spine)`} />
        {name && (
          <g fill="none" stroke={stitch} strokeWidth="1.8" strokeDasharray="6 5">
            <rect x="31" y="11" width="118" height="166" rx="3" />
            <path d="M31 151l15 26M149 151l-15 26M31 37l15-26M149 37l-15-26" />
          </g>
        )}
        {/* The thread it's tied with */}
        <g stroke="var(--brand)" fill="none">
          <path d="M2 128h156" strokeWidth={name ? 3.5 : 9} />
          {name && (
            <path
              d="M122 128c-9-14-20-9-14-1 4 4 10 3 14 1zM122 128c7-15 20-11 15-2-3 4-10 4-15 2zM121 129l-8 24M123 129l9 21"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </g>
      </svg>
      {name && (
        <span className="absolute inset-x-[15%] top-1/4 left-[24%] rounded-[2.5cqw] bg-khata-label px-[4%] pt-[5%] pb-[4%] text-center text-[11cqw]/[1.15] font-bold text-khata-ink">
          <span className="line-clamp-2 break-words">{name}</span>
        </span>
      )}
    </span>
  );
}
