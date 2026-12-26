import { rupees } from "../money";

// Written out because Tailwind only keeps class names it can find whole
const tones = [
  { stroke: "stroke-series-1", fill: "bg-series-1" },
  { stroke: "stroke-series-2", fill: "bg-series-2" },
  { stroke: "stroke-series-3", fill: "bg-series-3" },
  { stroke: "stroke-series-4", fill: "bg-series-4" },
  { stroke: "stroke-muted", fill: "bg-muted" },
];
const radius = 42;
const around = 2 * Math.PI * radius;
const gap = 2;

export function SpendingRing({ parts }: { parts: { category: string; amount: number }[] }) {
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  let before = 0;
  return (
    <div className="flex items-center gap-6 pt-2">
      <svg viewBox="0 0 100 100" className="size-28 shrink-0 -rotate-90" aria-hidden="true">
        {parts.map((part, i) => {
          const length = (part.amount / total) * around;
          const offset = -before;
          before += length;
          return (
            <circle
              key={part.category}
              cx="50"
              cy="50"
              r={radius}
              className={`fill-none ${tones[i]?.stroke}`}
              strokeWidth="12"
              strokeDasharray={`${Math.max(length - (parts.length > 1 ? gap : 0), 1)} ${around}`}
              strokeDashoffset={offset}
            />
          );
        })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {parts.map((part, i) => (
          <li key={part.category} className="flex items-center gap-2.5">
            <span className={`size-2.5 shrink-0 rounded-xs ${tones[i]?.fill}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-muted">{part.category}</span>
            <span className="font-medium">{rupees(part.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
