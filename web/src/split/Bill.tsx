import type { ReactNode } from "react";
import { rupees } from "../money";
import type { Item, View } from "./api";
import { extraName } from "./names";
import { show } from "./units";

/** Something on the bill to look at or change. Without an id, a new one. */
export type Opened = { what: "item" | "extra" | "person"; id?: string } | { what: "total" | "paid" | "place" };

/** The bill, with everyone's name written next to what they had. Every line opens to be changed. */
export function Bill({ view, onOpen }: { view: View; onOpen: (opened: Opened) => void }) {
  const { draft, sums, stage, talk } = view;
  const checking = stage === "check";
  const changed = new Set(talk.changed);
  // Before anyone has said anything, asking on every line is only noise
  const hasBegun = draft.items.some((item) => Object.keys(item.had).length);
  const amounts = Object.fromEntries(sums.extras.map((extra) => [extra.id, extra.amount]));

  return (
    <section aria-label="The bill" className="torn rounded-t-sheet bg-sheet pt-2 pb-6">
      {checking && (
        <Line onClick={() => onOpen({ what: "place" })} name={draft.place || "Name of the place"} faint={!draft.place} />
      )}
      <ul>
        {draft.items.map((item) => (
          <Line
            key={item.id}
            onClick={() => onOpen({ what: "item", id: item.id })}
            quantity={item.quantity}
            name={item.name}
            amount={rupees(item.amount)}
            changed={changed.has(item.id)}
          >
            {hasBegun && !checking && <WhoHadIt item={item} view={view} />}
          </Line>
        ))}
        {draft.extras.map((extra) => (
          <Line
            key={extra.id}
            onClick={() => onOpen({ what: "extra", id: extra.id })}
            name={extraName(extra)}
            amount={rupees(amounts[extra.id] ?? 0)}
            changed={changed.has(extra.id)}
            faint
          >
            {extra.people.length > 0 && (
              <Names>
                {extra.people.map((id) => (
                  <Name key={id}>{draft.people.find((person) => person.id === id)?.name}</Name>
                ))}
              </Names>
            )}
          </Line>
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
            changed={changed.has("paidgap")}
            faint
          />
        )}
        {checking ? (
          <Line
            onClick={() => onOpen({ what: "total" })}
            name="Total on the bill"
            amount={draft.total === null ? "Add" : rupees(draft.total)}
            strong
          />
        ) : (
          <li className="flex gap-3 px-5 py-3 text-lg/6 font-semibold">
            <span className="w-5" />
            <span className="flex-1">Total</span>
            <span className="tabular-nums">{rupees(sums.total)}</span>
          </li>
        )}
      </ul>
      <div className="flex flex-wrap gap-2 px-5 pt-3 pb-2">
        {!checking && <Add onClick={() => onOpen({ what: "person" })}>Add someone</Add>}
        <Add onClick={() => onOpen({ what: "item" })}>Add an item</Add>
        <Add onClick={() => onOpen({ what: "extra" })}>{checking ? "Add a tax or discount" : "Add a discount or tip"}</Add>
        {!checking && draft.paid === null && <Add onClick={() => onOpen({ what: "paid" })}>Set the amount paid</Add>}
      </div>
    </section>
  );
}

function Line({
  onClick,
  quantity,
  name,
  amount,
  changed,
  faint,
  strong,
  children,
}: {
  onClick: () => void;
  quantity?: number;
  name: string;
  amount?: string;
  changed?: boolean;
  faint?: boolean;
  strong?: boolean;
  children?: ReactNode;
}) {
  const Outer = amount === undefined ? "div" : "li";
  return (
    <Outer>
      <button type="button" onClick={onClick} className="group block w-full px-5 text-left -outline-offset-2 hover:bg-raised/50">
        <span
          className={`flex min-h-12 flex-col justify-center border-b py-3 transition-colors duration-700 ${changed ? "border-accent" : "border-line"}`}
        >
          <span className={`flex gap-3 text-lg/6 ${strong ? "font-semibold" : faint ? "text-muted" : "font-medium"}`}>
            <span className="w-5 shrink-0 font-normal text-muted tabular-nums">{quantity}</span>
            <span className="min-w-0 flex-1 break-words">{name}</span>
            <span className="tabular-nums">{amount}</span>
          </span>
          {children}
        </span>
      </button>
    </Outer>
  );
}

function WhoHadIt({ item, view }: { item: Item; view: View }) {
  const { people } = view.draft;
  const { left = "0", over = "0" } = view.sums.items.find((one) => one.id === item.id) ?? {};
  const shares = people.flatMap((person) => {
    const units = item.had[person.id];
    return units ? [{ ...person, units }] : [];
  });
  const [first] = shares;
  const everyone = people.length > 2 && shares.length === people.length && shares.every(({ units }) => units === first?.units);

  return (
    <Names>
      {everyone && first ? (
        <Name>
          Everyone <span className="text-muted">{show(first.units)} each</span>
        </Name>
      ) : (
        shares.map(({ id, name, units }) => (
          <Name key={id}>
            {name} {(item.quantity > 1 || units !== "1") && <span className="text-muted">{show(units)}</span>}
          </Name>
        ))
      )}
      {left !== "0" && (
        <span className="rounded-full border border-dashed border-accent px-2.5 py-px text-accent">
          {shares.length ? `${show(left)} left` : "Who had this?"}
        </span>
      )}
      {over !== "0" && <span className="py-px text-money-owed">{show(over)} too many</span>}
    </Names>
  );
}

function Names({ children }: { children: ReactNode }) {
  return <span className="mt-1.5 ml-8 flex flex-wrap gap-1.5">{children}</span>;
}

function Name({ children }: { children: ReactNode }) {
  return <span className="max-w-full truncate rounded-full bg-raised px-2.5 py-0.5">{children}</span>;
}

function Add({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-full bg-raised px-4 font-medium hover:opacity-80">
      {children}
    </button>
  );
}
