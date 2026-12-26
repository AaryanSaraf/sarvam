/** A coin with a voice line running through it. */
export function Logo() {
  return (
    <span className="flex h-11 items-center gap-3">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <circle cx="16" cy="16" r="16" className="fill-brand" />
        <path
          d="M0 16h7l3-7 5 15 4-11 2.5 3H32"
          className="fill-none stroke-on-brand"
          strokeWidth="2.25"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-xl font-semibold tracking-tight">PaiSay</span>
    </span>
  );
}
