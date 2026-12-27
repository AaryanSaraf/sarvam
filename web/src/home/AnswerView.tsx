import type { ReactNode } from "react";
import { onDay } from "@shared/days";
import { rupees } from "@shared/money";
import type { Answer, AnswerLine } from "@shared/server";
import { Link } from "wouter";

import { BigAmount } from "../ui/Amount";
import { row } from "../ui/buttons";
import { Face, type Someone } from "../ui/Face";
import { Tile } from "../ui/Tile";

type Props = {
  answer: Answer;
  known: Someone[];
  /** For taking a payment back. */
  onPayment?: (line: AnswerLine) => void;
  /** What to do about it. */
  children?: ReactNode;
};

/** A number, and what it's made of. */
export function AnswerView({ answer, known, onPayment, children }: Props) {
  const { friend, group, title, amount, note, lines } = answer;
  return (
    <div className="pb-10">
      <div className="flex items-center gap-3.5">
        {friend && <Face person={friend} className="size-15" />}
        <div className="min-w-0">
          <h2 className="text-[1.1875rem]/6 font-semibold break-words">{title}</h2>
          {friend && group && <p className="text-[0.9375rem]/5 text-muted">{group.name}</p>}
        </div>
      </div>
      <BigAmount paise={amount} className="mt-2.5 mb-3.5" />
      {children}
      {note && <p className="mb-1.5 text-muted">{note}</p>}
      <ul>
        {lines.map((line, i) => (
          <li key={i} className="border-b border-line">
            <Line line={line} known={known} onPayment={onPayment} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const lineLook = "flex min-h-13.5 w-full items-center gap-3 py-1.5";

function Line({ line, known, onPayment }: Pick<Props, "known" | "onPayment"> & { line: AnswerLine }) {
  const { kind, what, amount, split, batch, day, category } = line;
  const friend = kind === "other" ? known.find(({ name }) => what === name || what.endsWith(` ${name}`)) : undefined;
  const inside = (
    <>
      {friend ? <Face person={friend} className="size-8.5" /> : <Tile category={category} isPayment={kind !== "expense"} className="size-8.5" />}
      <span className="min-w-0 flex-1 text-lg/6 font-semibold break-words">{what}</span>
      {day && <span className="shrink-0 text-[0.9375rem] text-muted">{onDay(day)}</span>}
      <span className="amount min-w-15 shrink-0 text-right text-lg">{rupees(amount)}</span>
    </>
  );
  if (split)
    return (
      <Link href={`/split/${split}`} state={{ from: location.pathname }} className={`${row} ${lineLook}`}>
        {inside}
      </Link>
    );
  if (batch && onPayment)
    return (
      <button type="button" onClick={() => onPayment(line)} className={`${row} ${lineLook}`}>
        {inside}
      </button>
    );
  return <div className={lineLook}>{inside}</div>;
}
