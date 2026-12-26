import { rupees } from "../money";
import type { Draft, Extra, View } from "./api";

/** What to call every line of someone's share, by id. The last two are worked out by the server. */
export function lineNames(draft: Draft): Record<string, string> {
  return {
    ...Object.fromEntries(draft.items.map((item) => [item.id, item.name])),
    ...Object.fromEntries(draft.extras.map((extra) => [extra.id, extraName(extra)])),
    billgap: "Difference from the printed total",
    paidgap: `Difference from the ${rupees(draft.paid ?? 0)} paid`,
  };
}

export function extraName({ name, percent, up_to }: Extra): string {
  if (!percent) return name;
  const [top, bottom = "1"] = percent.split("/");
  const size = `${Number((Number(top) / Number(bottom)).toFixed(2))}%`;
  return `${name} ${size}${up_to ? ` up to ${rupees(up_to)}` : ""}`;
}

/** The split as a message to send to friends. */
export function asText({ draft, sums }: View): string {
  const names = Object.fromEntries(draft.people.map((person) => [person.id, person.name]));
  const lines = sums.people.filter((person) => person.amount).map((person) => `${names[person.id]}: ${rupees(person.amount)}`);
  if (sums.unassigned) lines.push(`Left to split: ${rupees(sums.unassigned)}`);
  return `${draft.place || "Bill"}, ${rupees(sums.total)}\n\n${lines.join("\n")}`;
}
