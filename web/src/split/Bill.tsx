import { type ReactNode, useEffect, useRef } from "react";
import { rupees } from "@shared/money";
import { called, extraName, whoHad } from "@shared/names";
import type { Draft, Item, Sums } from "@shared/server";
import { isMoreThanOne, show } from "@shared/units";

import { QuietButton, row } from "../ui/buttons";
import { Face } from "../ui/Face";

/** Something on the bill to look at or change. Without an id, a new one. */
export type Opened = { what: "item" | "extra" | "person"; id?: string } | { what: "total" | "paid" | "payer" | "place" | "told" };

const MOST_FACES = 4;

type Props = {
  draft: Draft;
  sums: Sums;
  /** Ids of the lines to point out. */
  marked: string[];
  checking?: boolean;
  /** Whether the lines pointed out are the ones being asked about. */
  asking?: boolean;
  onOpen: (opened: Opened) => void;
  /** More to do, after the buttons for adding something. */
  children?: ReactNode;
};

/** The bill, with faces on what each person had. Nothing here has to be clicked, but every line opens
 * to be fixed by hand. */
export function Bill({ draft, sums, marked, checking, asking, onOpen, children }: Props) {
  const amounts = Object.fromEntries(sums.extras.map((extra) => [extra.id, extra.amount]));
  const payer = draft.people.find((person) => person.id === draft.paid_by);
  const list = useRef<HTMLUListElement>(null);

  const markedNow = marked.join();
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const line = markedNow && list.current?.querySelector("[data-marked]");
    if (line) line.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [markedNow]);

  const line = (id: string, opened: Opened) => ({ marked: marked.includes(id), onClick: () => onOpen(opened) });
  return (
    <section aria-label="The bill" className="min-h-full rounded-t-paper bg-sheet px-4 pt-1 pb-18 shadow-paper wide:px-6 wide:pt-2">
      <ul ref={list}>
        {checking && <Line {...line("place", { what: "place" })} name={draft.place || "Name of the place"} faint={!draft.place} />}
        {draft.items.map((item) => {
          const over = sums.items.find((one) => one.id === item.id)?.over ?? "0";
          return (
            <Line
              key={item.id}
              {...line(item.id, { what: "item", id: item.id })}
              name={item.quantity > 1 ? `${item.quantity} ${item.name}` : item.name}
              amount={rupees(item.amount)}
              detail={!checking && (whoHad(item, draft.people) || (asking && marked.includes(item.id) && <span className="text-text">Nobody yet</span>))}
              problem={over === "0" ? "" : `${show(over)} too many`}
              faces={!checking && <Having item={item} people={draft.people} />}
            />
          );
        })}
        {draft.extras.map((extra) => (
          <Line
            key={extra.id}
            {...line(extra.id, { what: "extra", id: extra.id })}
            name={extraName(extra)}
            amount={rupees(amounts[extra.id] ?? 0)}
            detail={
              extra.people.length > 0 &&
              `Only ${draft.people
                .filter(({ id }) => extra.people.includes(id))
                .map(called)
                .join(", ")}`
            }
            faint
          />
        ))}
        {!checking && amounts.billgap !== undefined && (
          <Line {...line("billgap", { what: "total" })} name={`Difference from the printed ${rupees(draft.total ?? 0)}`} amount={rupees(amounts.billgap)} faint />
        )}
        {draft.paid !== null && <Line {...line("paidgap", { what: "paid" })} name={`Paid ${rupees(draft.paid)} in the end`} amount={rupees(amounts.paidgap ?? 0)} faint />}
        {payer && <Line {...line("payer", { what: "payer" })} name={`${called(payer)} paid`} faces={<Face person={payer} className="size-7.5" />} faint />}
        {checking && <Line {...line("total", { what: "total" })} name="Total on the bill" amount={draft.total === null ? "Add" : rupees(draft.total)} />}
      </ul>
      {draft.items.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-5">
          <QuietButton onClick={() => onOpen({ what: "item" })}>Add a dish</QuietButton>
          <QuietButton onClick={() => onOpen({ what: "extra" })}>{checking ? "Add a tax or discount" : "Add a discount or tip"}</QuietButton>
          {!checking && <QuietButton onClick={() => onOpen({ what: "person" })}>Add someone</QuietButton>}
          {!checking && !payer && draft.people.length > 1 && <QuietButton onClick={() => onOpen({ what: "payer" })}>Who paid?</QuietButton>}
          {!checking && draft.paid === null && <QuietButton onClick={() => onOpen({ what: "paid" })}>Set the amount paid</QuietButton>}
          {children}
        </div>
      )}
    </section>
  );
}

function Line({
  onClick,
  name,
  amount,
  detail,
  problem,
  faces,
  marked,
  faint,
}: {
  onClick: () => void;
  name: string;
  amount?: string;
  detail?: ReactNode;
  problem?: string;
  faces?: ReactNode;
  marked: boolean;
  faint?: boolean;
}) {
  return (
    <li data-marked={marked || undefined} className="scroll-my-16 border-b border-dashed border-tear last:border-0">
      <button
        type="button"
        onClick={onClick}
        className={`${row} -mx-2 flex w-[calc(100%+1rem)] flex-wrap items-center gap-x-2.5 gap-y-1.5 px-2 py-1.5 ${faint ? "min-h-11 text-muted" : "min-h-14.5"}`}
      >
        {/* With large text or a narrow phone, the faces go under the name instead of squeezing it */}
        <span className="min-w-0 flex-[1_1_5.5rem]">
          <span className={`block break-words ${faint ? "" : "text-lg/6 font-semibold"}`}>
            <span className={marked ? "marked text-text" : ""}>{name}</span>
          </span>
          {detail && <span className="block text-[0.9375rem]/5 text-pretty text-muted">{detail}</span>}
          {problem && <span className="block text-[0.9375rem]/5 text-money-owed">{problem}</span>}
        </span>
        <span className="ml-auto flex items-center gap-2.5">
          {faces}
          {amount && <span className={`min-w-12 text-right tabular-nums ${faint ? "" : "text-lg/6 font-semibold"}`}>{amount}</span>}
        </span>
      </button>
    </li>
  );
}

/** Whoever had it, with a number on those who had more than one. The words next to them say the same. */
function Having({ item, people }: { item: Item; people: Draft["people"] }) {
  const having = people.filter((person) => item.had[person.id]);
  const shown = having.length > MOST_FACES ? having.slice(0, MOST_FACES - 1) : having;
  const others = having.length - shown.length;
  return (
    <span className="flex shrink-0" aria-hidden="true">
      {shown.map((person, i) => {
        const units = item.had[person.id] ?? "0";
        const counted = item.quantity > 1 && isMoreThanOne(units);
        return (
          <span
            key={person.id}
            className={`relative animate-land rounded-full ring-2 ring-sheet ${counted ? "z-1 mr-1" : ""} ${i ? "-ml-1.5" : ""}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <Face person={person} className="size-7.5" />
            {counted && <span className="absolute -right-1 -bottom-1 min-w-4 rounded-full bg-text px-1 pt-px text-center text-xs/4 font-bold text-sheet">{show(units)}</span>}
          </span>
        );
      })}
      {others > 0 && <span className="z-1 -ml-1.5 flex size-7.5 items-center justify-center rounded-full bg-raised pt-0.5 text-sm font-bold ring-2 ring-sheet">+{others}</span>}
    </span>
  );
}

/** Everyone so far, with what they'd pay right now. For a phone, where there's no room for more about them. */
export function People({ draft, sums, marked, onOpen }: { draft: Draft; sums: Sums; marked: string[]; onOpen: (opened: Opened) => void }) {
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  if (draft.people.length === 1 && !sums.people.some((person) => person.amount)) return <JustYou draft={draft} className="px-5 pb-4" />;
  return (
    <ul aria-label="What everyone pays so far" className="flex flex-none overflow-x-auto px-2 pb-3 [scrollbar-width:none]">
      {draft.people.map((person) => (
        <li key={person.id} className="min-w-20.5 flex-[0_0_auto]">
          <button type="button" onClick={() => onOpen({ what: "person", id: person.id })} className={`${row} flex w-full flex-col items-center px-1.5 py-1`}>
            <Face person={person} className="size-10 animate-land" />
            <span className={`mt-1 block max-w-24 truncate text-[0.9375rem]/5 ${marked.includes(person.id) ? "marked text-text" : "text-muted"}`}>{called(person)}</span>
            <span className="amount block leading-5">{rupees(amounts[person.id] ?? 0)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Before anyone else has been named. */
export function JustYou({ draft, className = "" }: { draft: Draft; className?: string }) {
  const [me] = draft.people;
  return (
    <div className={`flex flex-none items-center gap-3.5 ${className}`}>
      {me && <Face person={me} className="size-14" />}
      <p className="text-pretty">
        <span className="block font-semibold">Just you so far.</span>
        <span className="text-muted">Friends show up here when you say their names.</span>
      </p>
    </div>
  );
}
