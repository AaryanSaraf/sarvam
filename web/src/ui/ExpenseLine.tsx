import { onDay } from "@shared/days";
import { rupees } from "@shared/money";
import type { ExpenseRow } from "@shared/server";
import { Link } from "wouter";

import { Balance } from "./Amount";
import { row } from "./buttons";
import { Tile } from "./Tile";

/** One expense in a list, and what it did to their balance. */
export function ExpenseLine({ expense, showsGroup }: { expense: ExpenseRow; showsGroup?: boolean }) {
  const { split, what, category, day, payer, amount, mine, group } = expense;
  return (
    <Link href={`/split/${split}`} state={{ from: location.pathname }} className={`${row} -mx-2 flex min-h-15.5 items-center gap-3 px-2 py-1.5`}>
      <Tile category={category} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg/6 font-semibold">{what}</span>
        <span className="block truncate text-[0.9375rem]/5 text-muted">
          {payer} paid {rupees(amount)}
          {showsGroup && group && ` in ${group}`}
        </span>
      </span>
      <span className="hidden shrink-0 text-[0.9375rem] text-muted wide:block">{onDay(day)}</span>
      <span className="flex min-w-22 justify-end">
        <Balance paise={mine} words={{ in: "you lent", out: "you owe" }} settled="Not you" />
      </span>
    </Link>
  );
}
