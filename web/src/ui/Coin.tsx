/** The coin from our logo. With a mood it's PaiSay itself, and the voice line is its mouth. */
export function Coin({ mood, className = "size-10" }: { mood?: "quiet" | "talking" | "thinking"; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
      <circle cx="16" cy="16" r="16" className="fill-brand" />
      {mood ? (
        <>
          <g className={`fill-on-brand ${mood === "thinking" ? "animate-think" : ""}`}>
            <circle cx="11.5" cy="12" r="1.7" />
            <circle cx="20.5" cy="12" r="1.7" />
          </g>
          <path
            d="M6 20h4l2-4 3 8.5 2.8-6.5 1.7 2H26"
            className={`origin-[16px_20px] fill-none stroke-on-brand ${mood === "talking" ? "animate-talk" : ""}`}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path d="M0 16h7l3-7 5 15 4-11 2.5 3H32" className="fill-none stroke-on-brand" strokeWidth="2.25" strokeLinejoin="round" />
      )}
    </svg>
  );
}
