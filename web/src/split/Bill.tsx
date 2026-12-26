import { type ReactNode, useEffect, useRef } from "react";
import { quietButton, row } from "../components/buttons";
import { Face } from "../components/Face";
import { rupees } from "../money";
import type { Item, View } from "./api";
import { called, extraName, whoHad } from "./names";
import { isMoreThanOne, show } from "./units";

/** Something on the bill to look at or change. Without an id, a new one. */
export type Opened =
  | { what: "item" | "extra" | "person"; id?: string }
  | { what: "total" | "paid" | "payer" | "place" };

const MOST_FACES = 4;

/** The bill, with faces on what each person had. Nothing here has to be tapped, but every line opens
 * to be fixed by hand. */
export function Bill({ view, photo, onOpen }: { view: View; photo?: ReactNode; onOpen: (opened: Opened) => void }) {
  const { draft, sums, stage, talk, next } = view;
  const checking = stage === "check";
  const amounts = Object.fromEntries(sums.extras.map((extra) => [extra.id, extra.amount]));
  const payer = draft.people.find((person) => person.id === draft.paid_by);
  // Before anyone has said anything, asking on every line is only noise
  const hasBegun = draft.items.some((item) => Object.keys(item.had).length);
  // What we're asking about, or else what the last thing they said changed
  const asking = hasBegun && talk.topic !== "unclear" ? next.about : [];
  const marked = new Set(asking.length ? asking : talk.changed);

  const list = useRef<HTMLUListElement>(null);
  const markedNow = [...marked].join();
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const line = markedNow && list.current?.querySelector("[data-marked]");
    if (line) line.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [markedNow]);

  return (
    <section aria-label="The bill" className="mx-3 min-h-full rounded-t-paper bg-sheet px-4 pt-1 pb-24 shadow-paper">
      <ul ref={list}>
        {checking && (
          <Line onClick={() => onOpen({ what: "place" })} name={draft.place || "Name of the place"} faint={!draft.place} />
        )}
        {draft.items.map((item) => (
          <Line
            key={item.id}
            onClick={() => onOpen({ what: "item", id: item.id })}
            name={item.quantity > 1 ? `${item.quantity} ${item.name}` : item.name}
            amount={rupees(item.amount)}
            marked={marked.has(item.id)}
            detail={
              !checking &&
              (whoHad(item, draft.people) || (marked.has(item.id) && <span className="text-text">Nobody yet</span>))
            }
            problem={tooMany(item, view)}
            faces={!checking && <Faces item={item} view={view} />}
          />
        ))}
        {draft.extras.map((extra) => (
          <Line
            key={extra.id}
            onClick={() => onOpen({ what: "extra", id: extra.id })}
            name={extraName(extra)}
            amount={rupees(amounts[extra.id] ?? 0)}
            marked={marked.has(extra.id)}
            detail={
              extra.people.length > 0 &&
              `Only ${draft.people.filter(({ id }) => extra.people.includes(id)).map(called).join(", ")}`
            }
            faint
          />
        ))}
        {!checking && amounts.billgap !== undefined && (
          <Line
            onClick={() => onOpen({ what: "total" })}
            name={`Difference from the printed ${rupees(draft.total ?? 0)}`}
            amount={rupees(amounts.billgap)}
            faint
          />
        )}
        {draft.paid !== null && (
          <Line
            onClick={() => onOpen({ what: "paid" })}
            name={`Paid ${rupees(draft.paid)} in the end`}
            amount={rupees(amounts.paidgap ?? 0)}
            marked={marked.has("paidgap")}
            faint
          />
        )}
        {payer && (
          <Line
            onClick={() => onOpen({ what: "payer" })}
            name={`${called(payer)} paid`}
            marked={marked.has("payer")}
            faces={<Face person={payer} className="size-7.5" />}
            faint
          />
        )}
        {checking && (
          <Line
            onClick={() => onOpen({ what: "total" })}
            name="Total on the bill"
            amount={draft.total === null ? "Add" : rupees(draft.total)}
          />
        )}
      </ul>
      <div className={`flex flex-wrap gap-2 pt-5 ${draft.items.length ? "" : "hidden"}`}>
        <Add onClick={() => onOpen({ what: "item" })}>Add a dish</Add>
        <Add onClick={() => onOpen({ what: "extra" })}>{checking ? "Add a tax or discount" : "Add a discount or tip"}</Add>
        {!checking && <Add onClick={() => onOpen({ what: "person" })}>Add someone</Add>}
        {!checking && !payer && draft.people.length > 1 && <Add onClick={() => onOpen({ what: "payer" })}>Who paid?</Add>}
        {!checking && draft.paid === null && <Add onClick={() => onOpen({ what: "paid" })}>Set the amount paid</Add>}
        {photo}
      </div>
    </section>
  );
}

function tooMany(item: Item, view: View): string | undefined {
  const over = view.sums.items.find((one) => one.id === item.id)?.over ?? "0";
  return over === "0" ? undefined : `${show(over)} too many`;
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
  marked?: boolean;
  faint?: boolean;
}) {
  return (
    <li data-marked={marked || undefined} className="scroll-mb-16 border-b border-dashed border-tear last:border-0">
      <button
        type="button"
        onClick={onClick}
        className={`${row} flex w-full flex-wrap items-center gap-x-2.5 gap-y-1.5 py-1.5 ${faint ? "min-h-11 text-muted" : "min-h-14.5"}`}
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
          {amount && (
            <span className={`min-w-12 text-right tabular-nums ${faint ? "" : "text-lg/6 font-semibold"}`}>{amount}</span>
          )}
        </span>
      </button>
    </li>
  );
}

function Faces({ item, view }: { item: Item; view: View }) {
  const having = view.draft.people.filter((person) => item.had[person.id]);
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
            className={`relative animate-land rounded-full ring-2 ring-sheet ${counted ? "z-1 mr-1" : i ? "-ml-1.5" : ""}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <Face person={person} className="size-7.5" />
            {counted && (
              <span className="absolute -right-1 -bottom-1 min-w-4 rounded-full bg-text px-1 pt-px text-center text-xs/4 font-bold text-sheet">
                {show(units)}
              </span>
            )}
          </span>
        );
      })}
      {others > 0 && (
        <span className="z-1 -ml-1.5 flex size-7.5 items-center justify-center rounded-full bg-raised pt-0.5 text-sm font-bold ring-2 ring-sheet">
          +{others}
        </span>
      )}
    </span>
  );
}

function Add({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className={quietButton}>
      {children}
    </button>
  );
}
