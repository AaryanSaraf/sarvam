import { useState } from "react";

import { asDecimal, extraKinds, NEEDS_AMOUNT, printedKinds, withPerson } from "./edits.ts";
import { forField, toPaise } from "./money.ts";
import { type Draft, type Extra, type ExtraKind, type Item, newId, type Person, type View } from "./server.ts";
import { type Had, left, shareEqually, show, step } from "./units.ts";

/* What each form about a split holds, what's wrong with it, and the split it makes. The apps only lay them out.
 * `changed` gives nothing back while something still has to be filled in, and from then on `problems` says what. */

const swapped = <Part extends { id: string }>(parts: Part[], part: Part) =>
  parts.some(({ id }) => id === part.id) ? parts.map((one) => (one.id === part.id ? part : one)) : [...parts, part];

const without = <Part extends { id: string }>(parts: Part[], id: string) => parts.filter((one) => one.id !== id);

/** What a line says, and who had it. */
export function useItemForm(draft: Draft, item?: Item) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1));
  const [amount, setAmount] = useState(item ? forField(item.amount) : "");
  const [shared, setShared] = useState({ people: draft.people, had: item?.had ?? {} });
  const [checked, setChecked] = useState(false);
  const count = /^\d{1,3}$/.test(quantity.trim()) ? Number(quantity) : 0;
  const paise = toPaise(amount);

  return {
    name,
    setName,
    quantity,
    setQuantity,
    amount,
    setAmount,
    ...shared,
    setShared,
    count: count || 1,
    priceLabel: count > 1 ? `Price for all ${count}` : "Price",
    problems: {
      name: checked && !name.trim() ? "Give it a name" : undefined,
      quantity: checked && !count ? "1 or more" : undefined,
      amount: checked && paise === undefined ? NEEDS_AMOUNT : undefined,
    },
    changed(): Draft | undefined {
      setChecked(true);
      if (!name.trim() || !count || paise === undefined) return;
      const { people, had } = shared;
      // With amounts changed by hand, what was counted in pieces doesn't hold any more
      const pieces = item && JSON.stringify(item.had) === JSON.stringify(had) ? item.pieces : {};
      const saved = { id: item?.id ?? newId("i", draft.items), name: name.trim(), quantity: count, amount: paise, had, pieces, fixed: item?.fixed ?? {} };
      return { ...draft, people, items: swapped(draft.items, saved) };
    },
    removed: item && !draft.no_bill ? () => ({ ...draft, items: without(draft.items, item.id) }) : undefined,
  };
}

/** Who had a line, and how much of it. `onChange` also gets the people, because someone new can be added. */
export function useWhoHadIt(quantity: number, people: Person[], had: Had, onChange: (people: Person[], had: Had) => void) {
  const [newcomer, setNewcomer] = useState("");
  const having = people.filter((person) => had[person.id]).map((person) => person.id);
  const remaining = left(had, quantity);
  const isOver = remaining.startsWith("-");
  return {
    newcomer,
    setNewcomer,
    isOver,
    about: isOver
      ? `That’s ${show(remaining.slice(1))} more than there is.`
      : remaining === "0"
        ? "None left."
        : quantity === 1 && !having.length
          ? "Nobody has it."
          : `${show(remaining)} of ${quantity} left.`,
    hasAny: having.length > 0,
    /** How many could share it equally, when that's not everyone. */
    some: quantity > 1 && having.length > 1 && having.length < people.length ? having.length : 0,
    give: (who: string, by: 1 | -1) => onChange(people, step(had, who, by, quantity)),
    everyoneEqually: () => onChange(people, shareEqually(people.map((one) => one.id), quantity)),
    someEqually: () => onChange(people, shareEqually(having, quantity)),
    nobody: () => onChange(people, {}),
    add() {
      const typed = newcomer.trim();
      if (!typed) return;
      const known = people.find((person) => person.name.toLowerCase() === typed.toLowerCase());
      const person = known ?? { id: newId("p", people), name: typed, face: null, colour: null, friend: null };
      onChange(known ? people : [...people, person], step(had, person.id, 1, quantity));
      setNewcomer("");
    },
  };
}

/** Tax, a discount, a tip or cashback. */
export function useExtraForm({ draft, stage }: View, extra?: Extra) {
  const isPrinted = stage === "check";
  const [kind, setKind] = useState<ExtraKind>(extra?.kind ?? (isPrinted ? "charge" : "discount"));
  const [name, setName] = useState(extra?.name ?? "");
  const [unit, setUnit] = useState<"rupees" | "percent">(extra?.percent ? "percent" : "rupees");
  const [size, setSize] = useState(extra ? (extra.percent ? asDecimal(extra.percent) : forField(extra.amount ?? 0)) : "");
  const [upTo, setUpTo] = useState(extra?.up_to ? forField(extra.up_to) : "");
  const [people, setPeople] = useState(extra?.people ?? []);
  const [equally, setEqually] = useState(extra?.equally ?? false);
  const [checked, setChecked] = useState(false);

  const amount = toPaise(size);
  const isPercent = unit === "percent";
  const fits = isPercent ? /^\d{1,3}(\.\d+)?$/.test(size.trim()) && Number(size) > 0 && Number(size) <= 100 : amount !== undefined;
  const limit = upTo.trim() ? toPaise(upTo) : null;
  const options = isPrinted ? printedKinds : extraKinds;

  return {
    title: extra?.name ?? (isPrinted ? "Add a tax or discount" : "Add a discount or tip"),
    options,
    kind,
    setKind,
    name,
    setName,
    unit,
    setUnit,
    isPercent,
    size,
    setSize,
    upTo,
    setUpTo,
    people,
    setPeople,
    toggle: (id: string) => setPeople(people.includes(id) ? people.filter((one) => one !== id) : [...people, id]),
    how: equally ? "equal" : "share",
    setHow: (how: string) => setEqually(how === "equal"),
    problems: {
      size: !checked || fits ? undefined : isPercent ? "Enter a number up to 100" : NEEDS_AMOUNT,
      upTo: checked && limit === undefined ? NEEDS_AMOUNT : undefined,
    },
    changed(): Draft | undefined {
      setChecked(true);
      if (!fits || limit === undefined) return;
      const saved: Extra = {
        id: extra?.id ?? newId("x", draft.extras),
        kind,
        name: name.trim() || (options[kind] ?? extraKinds[kind]),
        amount: isPercent ? null : (amount ?? 0),
        percent: isPercent ? size.trim() : null,
        up_to: isPercent ? limit : null,
        equally,
        people,
        printed: extra?.printed ?? isPrinted,
      };
      return { ...draft, extras: swapped(draft.extras, saved) };
    },
    removed: extra && (() => ({ ...draft, extras: without(draft.extras, extra.id) })),
  };
}

/** The total printed on the bill, or what was handed over in the end. */
export function useAmountForm(draft: Draft, which: "total" | "paid") {
  const now = draft[which];
  const [amount, setAmount] = useState(now === null ? "" : forField(now));
  const [checked, setChecked] = useState(false);
  const paise = amount.trim() ? toPaise(amount) : null;
  const isTotal = which === "total";
  return {
    title: isTotal ? "Total on the bill" : "Amount paid in the end",
    help: isTotal
      ? "Leave it empty to go by what the lines add up to."
      : "Any difference from the bill is shared by what each person had. Leave it empty if the bill was paid as it is.",
    amount,
    setAmount,
    problem: checked && paise === undefined ? NEEDS_AMOUNT : undefined,
    changed(): Draft | undefined {
      setChecked(true);
      return paise === undefined ? undefined : { ...draft, [which]: paise };
    },
  };
}

/** Someone's name and picture, or somebody new. */
export function usePersonForm(draft: Draft, person?: Person) {
  const [name, setName] = useState(person?.name ?? "");
  const [face, setFace] = useState(person?.face ?? null);
  const [checked, setChecked] = useState(false);
  const id = person?.id ?? newId("p", draft.people);
  const isTaken = draft.people.some((one) => one.id !== id && one.name.toLowerCase() === name.trim().toLowerCase());
  const problem = !name.trim() ? "Enter a name" : isTaken ? "Someone here already has that name" : undefined;
  return {
    id,
    name,
    setName,
    face,
    setFace,
    /** As they'd look with what's typed so far. */
    looks: { id, name: name.trim() || "?", colour: person?.colour },
    problem: checked ? problem : undefined,
    changed(): Draft | undefined {
      setChecked(true);
      if (problem) return;
      return withPerson(draft, { id, name: name.trim(), face, colour: person?.colour ?? null, friend: person?.friend ?? null });
    },
  };
}

/** Everything about an expense that has no bill, besides who was in it. */
export function useToldForm({ draft, day: shown }: View) {
  const [item] = draft.items;
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item?.amount ? forField(item.amount) : "");
  const [category, setCategory] = useState(draft.category);
  const [day, setDay] = useState(shown);
  const [payer, setPayer] = useState(draft.paid_by ?? "");
  const [group, setGroup] = useState(draft.group ?? "");
  const [checked, setChecked] = useState(false);
  const paise = toPaise(amount);
  return {
    name,
    setName,
    amount,
    setAmount,
    category,
    setCategory,
    day,
    setDay,
    payer,
    setPayer,
    group,
    setGroup,
    problems: {
      name: checked && !name.trim() ? "Give it a name" : undefined,
      amount: checked && !paise ? NEEDS_AMOUNT : undefined,
    },
    changed(): Draft | undefined {
      setChecked(true);
      if (!name.trim() || !paise) return;
      const everyone = Object.fromEntries(draft.people.map((person) => [person.id, `1/${draft.people.length}`]));
      const saved = { ...(item ?? { id: "i1", quantity: 1, had: everyone, pieces: {}, fixed: {} }), name: name.trim(), amount: paise };
      return { ...draft, items: [saved], category, day: day === shown ? draft.day : day, paid_by: payer || null, group: group || null };
    },
  };
}
