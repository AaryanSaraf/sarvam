import { rupees } from "./money.ts";
import type { Category, Draft, Extra, FaceName, Item, View } from "./server.ts";
import { isMoreThanOne, left, show } from "./units.ts";

/** What to call someone on screen. The speaker is "Me" on the server until they give a name. */
export function called({ id, name }: { id: string; name: string }): string {
  return id === "me" && name === "Me" ? "You" : name;
}

/** What to call every line of someone's share, by id. The last two are worked out by the server. */
export function lineNames(draft: Draft): Record<string, string> {
  return {
    ...Object.fromEntries(draft.items.map((item) => [item.id, item.name])),
    ...Object.fromEntries(draft.extras.map((extra) => [extra.id, extraName(extra)])),
    billgap: "Difference from the printed total",
    paidgap: `Difference from the ${rupees(draft.paid ?? 0)} paid`,
  };
}

export function percentage(percent: string): string {
  const [top, bottom = "1"] = percent.split("/");
  return `${Number((Number(top) / Number(bottom)).toFixed(2))}%`;
}

export function extraName({ name, percent, up_to }: Extra): string {
  // Bills often print it in the name already
  if (!percent || name.includes("%")) return name;
  return `${name} ${percentage(percent)}${up_to ? ` up to ${rupees(up_to)}` : ""}`;
}

/** Who had a dish, in a few words: "Everyone", "Rahul 2, others 1", "You, Priya, half each". */
export function whoHad(item: Item, people: Draft["people"]): string {
  const shares = people.flatMap((person) => {
    const units = item.had[person.id];
    return units ? [{ who: called(person), units }] : [];
  });
  const [first, ...others] = shares;
  if (!first) return "";
  const several = item.quantity > 1;
  const waiting = left(item.had, item.quantity);
  const rest = waiting === "0" || waiting.startsWith("-") ? "" : `, ${show(waiting)} left`;

  if (!others.length) return first.who + (several || first.units !== "1" ? ` ${show(first.units)}` : "") + rest;
  const each = first.units === "1/2" ? "half each" : `${show(first.units)} each`;
  if (others.every(({ units }) => units === first.units)) {
    if (shares.length === people.length && people.length > 2) return `Everyone${several ? `, ${each}` : ""}${rest}`;
    if (shares.length > 3) return `${shares.length} people, ${each}${rest}`;
    return `${shares.map(({ who }) => who).join(", ")}, ${each}${rest}`;
  }
  if (shares.length > 2) {
    // One who had more or less than all the others
    const odd = shares.find((one) => {
      const [second, ...more] = shares.filter((other) => other !== one);
      return second && second.units !== one.units && more.every(({ units }) => units === second.units);
    });
    const usual = shares.find((one) => one !== odd);
    if (odd && usual) return `${odd.who} ${show(odd.units)}, others ${show(usual.units)}${rest}`;
  }
  if (shares.length > 3) return `${shares.length} people${rest}`;
  return shares.map(({ who, units }) => `${who} ${show(units)}`).join(", ") + rest;
}

/** What someone had: "Paneer Tikka, half the Dal Makhani, 2 Butter Naan". */
export function whatTheyHad(id: string, draft: Draft): string {
  const had = draft.items.flatMap((item) => {
    const units = item.had[id];
    if (!units) return [];
    if (units === "1/2" && item.quantity === 1) return [`half the ${item.name}`];
    return [isMoreThanOne(units) ? `${show(units)} ${item.name}` : item.name];
  });
  const text = had.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Why the total isn't what's printed: "after 20% off and ₹50 cashback". */
export function whatChanged(draft: Draft): string {
  if (draft.paid !== null) return "on the bill";
  const told = draft.extras.filter((extra) => !extra.printed);
  const sizes = (kinds: Extra["kind"][]) =>
    told
      .filter((extra) => kinds.includes(extra.kind))
      .map(({ kind, percent, amount }) => {
        const size = percent ? percentage(percent) : rupees(amount ?? 0);
        return kind === "discount" ? `${size} off` : `${size} ${kind === "charge" ? "extra" : kind}`;
      });
  const list = (parts: string[]) => [parts.slice(0, -1).join(", "), parts.at(-1)].filter(Boolean).join(" and ");
  const [less, more] = [list(sizes(["discount", "cashback"])), list(sizes(["tip", "charge"]))];
  return [less && `after ${less}`, more && `plus ${more}`].filter(Boolean).join(", ") || "on the bill";
}

/** The split as a message to send to friends. */
export function asText({ draft, sums }: View): string {
  const names = Object.fromEntries(draft.people.map((person) => [person.id, person.name]));
  const lines = sums.people.filter((person) => person.amount).map((person) => `${names[person.id]}: ${rupees(person.amount)}`);
  if (sums.unassigned) lines.push(`Left to split: ${rupees(sums.unassigned)}`);
  const what = draft.no_bill ? draft.items[0]?.name : draft.place;
  return `${what || "Bill"}, ${rupees(sums.total)}\n\n${lines.join("\n")}`;
}

export const faceNames: Record<FaceName, string> = {
  crop: "Short hair",
  beard: "Beard",
  long: "Long hair",
  curls: "Curls and glasses",
  bun: "Hair in a bun",
};

export const categoryNames: Record<Category, string> = {
  food: "Food",
  groceries: "Groceries",
  travel: "Travel",
  bike: "Bike",
  stay: "Stay",
  fuel: "Fuel",
  bills: "Bills",
  shopping: "Shopping",
  fun: "Going out",
  other: "Other",
};
