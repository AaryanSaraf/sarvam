import type { ReactNode } from "react";
import { rupees } from "@shared/money";
import { called, whatChanged, whatTheyHad } from "@shared/names";
import type { Draft, Friend, Sums, View } from "@shared/server";

import { BigAmount } from "../ui/Amount";
import { QuietButton, row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { JustYou, type Opened } from "./Bill";

export type Newcomers = {
  knows: View["knows"];
  /** Friends that somebody new could be. */
  alike: Record<string, Friend[]>;
  onPick: (person: string, friend: Friend) => void;
};
type Props = Newcomers & {
  draft: Draft;
  sums: Sums;
  /** Ids of the people to point out. */
  marked: string[];
  onOpen: (opened: Opened) => void;
  /** To the bill, when it isn't next to this. */
  onBack?: () => void;
  children?: ReactNode;
};

/** What each person had, and what that comes to. On its own on a phone, and next to the bill where there's room. */
export function Shares({ draft, sums, marked, knows, alike, onPick, onOpen, onBack, children }: Props) {
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const billed = draft.total ?? sums.lines_total;
  const isAlone = draft.people.length === 1 && !sums.people.some((person) => person.amount);
  return (
    <section aria-label="Everyone’s share">
      <p className="text-lg/6 text-muted">
        {billed === sums.total ? (
          "The whole bill"
        ) : (
          <>
            <s className="font-semibold tabular-nums">
              <span className="sr-only">Instead of </span>
              {rupees(billed)}
            </s>{" "}
            {whatChanged(draft)}
          </>
        )}
      </p>
      <BigAmount paise={sums.total} size={onBack ? "huge" : "large"} />
      {isAlone ? (
        <JustYou draft={draft} className="mt-5 border-t border-line pt-5" />
      ) : (
        <ul className="mt-2.5 border-t border-line">
          {draft.people.map((person) => (
            <li key={person.id} className="border-b border-line">
              <button type="button" onClick={() => onOpen({ what: "person", id: person.id })} className={`${row} -mx-2 flex min-h-18.5 w-[calc(100%+1rem)] items-center gap-3.5 px-2 py-3`}>
                <Face person={person} className="size-12 animate-land" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[1.1875rem]/6 font-semibold break-words">
                    <span className={marked.includes(person.id) ? "marked" : ""}>{called(person)}</span>
                  </span>
                  {knows[person.id] === "new" && <span className="block text-[0.9375rem]/5 font-semibold">Not in your friends yet</span>}
                  <span className="block text-[0.9375rem]/5 text-pretty text-muted">
                    {[whatTheyHad(person.id, draft) || "Nothing on the bill", person.id === draft.paid_by && "paid the bill"].filter(Boolean).join(", ")}
                  </span>
                </span>
                <span className="amount self-start pt-1.5 text-[1.375rem]/7">{rupees(amounts[person.id] ?? 0)}</span>
              </button>
              <Hint friends={alike[person.id]} onPick={(friend) => onPick(person.id, friend)} className="pl-15.5" />
            </li>
          ))}
        </ul>
      )}
      {!isAlone && sums.unassigned > 0 && !onBack && <p className="pt-4 text-muted">{rupees(sums.unassigned)} left to split</p>}
      <div className="flex flex-wrap gap-2 pt-4.5">
        {onBack && !draft.paid_by && draft.people.length > 1 && <QuietButton onClick={() => onOpen({ what: "payer" })}>Who paid?</QuietButton>}
        {onBack && sums.unassigned > 0 && <QuietButton onClick={onBack}>{rupees(sums.unassigned)} left to split</QuietButton>}
        {children}
      </div>
    </section>
  );
}

/** Under somebody new whose name is close to a friend's. Nothing changes unless it's clicked. */
export function Hint({ friends = [], onPick, className }: { friends?: Friend[]; onPick: (friend: Friend) => void; className: string }) {
  if (!friends.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 pb-3 ${className}`}>
      {friends.map((friend) => (
        <QuietButton key={friend.id} onClick={() => onPick(friend)}>
          Did you mean {friend.name}?
        </QuietButton>
      ))}
    </div>
  );
}
