import type { KeyboardEvent } from "react";
import { rupees } from "../money";
import { type Month, monthName } from "../month";

type Props = {
  month: Month;
  days: number[];
  /** Last day that has happened. Later days are drawn fainter and can't be picked. */
  until: number;
  /** Day of the month that is today, if today is in this month */
  today?: number;
  picked?: number;
  onPick: (day: number | undefined) => void;
};

/** A bar per day. Point at a day, or use the arrow keys, to read it. */
export function MonthChart({ month, days, until, today, picked, onPick }: Props) {
  const most = Math.max(...days, 1);
  const at = picked ?? until;

  function onKeyDown(event: KeyboardEvent) {
    const next = {
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      Home: 1,
      End: until,
    }[event.key];
    if (event.key === "Escape") onPick(undefined);
    if (next === undefined) return;
    event.preventDefault();
    onPick(Math.min(until, Math.max(1, next)));
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`Spending by day in ${monthName(month)}`}
      aria-valuemin={1}
      aria-valuemax={until}
      aria-valuenow={at}
      aria-valuetext={`${at} ${monthName(month)}, ${rupees(days[at - 1] ?? 0)}`}
      onKeyDown={onKeyDown}
      onPointerLeave={() => onPick(undefined)}
      onBlur={() => onPick(undefined)}
      className="flex touch-pan-y rounded-lg"
    >
      {days.map((amount, i) => {
        const day = i + 1;
        const future = day > until;
        const tone = day === today ? "bg-accent" : future ? "bg-line" : amount ? "bg-text" : "bg-muted";
        return (
          <div
            key={day}
            className="flex-1"
            onPointerEnter={() => !future && onPick(day)}
            onPointerDown={() => !future && onPick(day)}
          >
            <div className="flex h-32 items-end justify-center">
              <div
                className={`w-3/5 max-w-3 transition-opacity ${tone} ${amount ? "rounded-t-sm" : ""} ${
                  picked && picked !== day ? "opacity-40" : ""
                }`}
                style={{ height: amount ? `max(4px, ${(amount / most) * 100}%)` : 2 }}
              />
            </div>
            <div className="mt-2 flex h-5 justify-center text-sm/5 text-muted">{i % 7 === 0 && day}</div>
          </div>
        );
      })}
    </div>
  );
}
