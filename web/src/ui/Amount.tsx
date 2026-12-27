import { rupees } from "@shared/money";

const sizes = {
  huge: { usual: "text-[4.5rem]/[1.05] wide:text-[5.5rem]/[1.05]", long: "text-[3.25rem]/[1.1] wide:text-[4.25rem]/[1.08]" },
  large: { usual: "text-[3.75rem]/[1.05]", long: "text-[2.75rem]/[1.1]" },
};

/** The number a page is about. Long ones get smaller figures so they stay on one line. */
export function BigAmount({ paise, size = "huge", className = "" }: { paise: number; size?: keyof typeof sizes; className?: string }) {
  const text = rupees(paise);
  return <p className={`amount ${sizes[size][text.length > 8 ? "long" : "usual"]} ${className}`}>{text}</p>;
}

/** What someone owes, green when it's coming in and red when it's going out. */
export function Balance({ paise, words, settled = "Settled" }: { paise: number; words: { in: string; out: string }; settled?: string }) {
  if (!paise) return <span className="shrink-0 text-muted">{settled}</span>;
  return (
    <span className="shrink-0 text-right">
      <span className={`amount block text-xl/6 ${paise > 0 ? "text-money-in" : "text-money-owed"}`}>{rupees(Math.abs(paise))}</span>
      <span className="block text-[0.9375rem]/5 text-muted">{paise > 0 ? words.in : words.out}</span>
    </span>
  );
}
