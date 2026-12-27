import type { ReactNode } from "react";
import { onDay } from "@shared/days";
import { rupees } from "@shared/money";
import { called } from "@shared/names";
import type { Draft, Sums } from "@shared/server";

import { BigAmount } from "../ui/Amount";
import { QuietButton, row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Tile } from "../ui/Tile";
import type { Opened } from "./Bill";
import { Hint, type Newcomers } from "./Shares";

type Props = Newcomers & {
  draft: Draft;
  sums: Sums;
  day: string;
  group: string;
  marked: string[];
  /** Everyone's amounts before the last correction, shown struck through next to the new ones. */
  was?: Sums;
  onOpen: (opened: Opened) => void;
  /** A friend added it, so it can't be changed here. */
  isTheirs?: boolean;
  children?: ReactNode;
};

/** An expense without a bill, to check before it's saved. */
export function Told({ draft, sums, day, group, marked, was, knows, alike, onPick, onOpen, isTheirs, children }: Props) {
  const [item] = draft.items;
  const payer = draft.people.find((person) => person.id === draft.paid_by);
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const before = Object.fromEntries((was?.people ?? []).map((person) => [person.id, person.amount]));
  // Someone joining changes the expense too, but it's their name to point at
  const isRenamed = !!item && marked.includes(item.id) && !draft.people.some(({ id }) => marked.includes(id));
  const isMoved = marked.some((id) => id === "payer" || id === "day" || id === "group");
  const about = [onDay(day), payer && `${payer.id === "me" ? "you" : called(payer)} paid`, group].filter(Boolean).join(", ");
  const line = `${row} -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 px-2`;

  return (
    <div className="mx-auto max-w-xl px-4 pt-1 pb-16">
      <section aria-label="The expense" className="rounded-[1.625rem] bg-sheet px-5 pt-4 pb-2 shadow-paper wide:px-7 wide:pt-5 wide:pb-3">
        <button type="button" onClick={() => onOpen({ what: "told" })} className={`${line} py-1.5`}>
          <Tile category={draft.category} className="size-11" />
          <span className="min-w-0 flex-1">
            <span className="block text-xl/6 font-semibold break-words">
              <span className={isRenamed ? "marked" : ""}>{item?.name ?? "Expense"}</span>
            </span>
            <span className="block text-[0.9375rem]/5">
              <span className={isMoved ? "marked" : "text-muted"}>{about}</span>
            </span>
          </span>
          {!isTheirs && <span className="sr-only">. Change it</span>}
        </button>
        <BigAmount paise={sums.total} className="mt-2.5 mb-2" />
        <ul>
          {draft.people.map((person) => {
            const amount = amounts[person.id] ?? 0;
            const old = before[person.id];
            return (
              <li key={person.id} className="border-t border-dashed border-tear">
                <button type="button" onClick={() => onOpen({ what: "person", id: person.id })} className={`${line} min-h-14.5`}>
                  <Face person={person} className="size-9.5 animate-land" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className={`text-[1.1875rem]/6.5 font-semibold ${marked.includes(person.id) ? "marked" : ""}`}>{called(person)}</span>
                    {knows[person.id] === "new" && <span className="block text-[0.9375rem]/5 font-semibold">Not in your friends yet</span>}
                  </span>
                  {old !== undefined && old !== amount && old > 0 && (
                    <s className="amount text-muted">
                      <span className="sr-only">It was </span>
                      {rupees(old)}
                    </s>
                  )}
                  <span className="amount text-xl/6.5">{rupees(amount)}</span>
                </button>
                <Hint friends={alike[person.id]} onPick={(friend) => onPick(person.id, friend)} className="pl-12.5" />
              </li>
            );
          })}
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-2 px-1 pt-4.5">
        {!isTheirs && <QuietButton onClick={() => onOpen({ what: "person" })}>Add someone</QuietButton>}
        {!isTheirs && item && draft.people.length > 1 && <QuietButton onClick={() => onOpen({ what: "item", id: item.id })}>Change the parts</QuietButton>}
        {!isTheirs && !payer && draft.people.length > 1 && <QuietButton onClick={() => onOpen({ what: "payer" })}>Who paid?</QuietButton>}
        {children}
      </div>
    </div>
  );
}
