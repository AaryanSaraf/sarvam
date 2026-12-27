import { before, onDay, today } from "./days.ts";
import { rupees } from "./money.ts";
import { called } from "./names.ts";
import type { Draft, ExtraKind, HomeReply, Person, View } from "./server.ts";
import { step, takeOff } from "./units.ts";

/* What the forms and cards for looking a split over have in common. */

export const NEEDS_AMOUNT = "Enter an amount, like 240 or 99.50";

export const extraKinds: Record<ExtraKind, string> = { discount: "Discount", cashback: "Cashback", tip: "Tip", charge: "Extra charge" };
/** Tips and cashback happen after the bill is printed. */
export const printedKinds: Partial<typeof extraKinds> = { charge: "Tax or charge", discount: "Discount" };

export const payers = (draft: Draft): Record<string, string> => ({
  ...Object.fromEntries(draft.people.map((person) => [person.id, called(person)])),
  "": "Not sure",
});

/** The last few days to pick from, and the one it has now. */
export function dayChoices(chosen: string, now = today()): Record<string, string> {
  const days = new Set([0, 1, 2, 3, 4].map((ago) => before(now, ago)).concat(chosen));
  const name = (day: string) => (day === now ? "Today" : day === before(now, 1) ? "Yesterday" : onDay(day));
  return Object.fromEntries([...days].map((day) => [day, name(day)]));
}

/** "25/2" as 12.5 */
export function asDecimal(percent: string): string {
  const [top, bottom = "1"] = percent.split("/");
  return String(Number((Number(top) / Number(bottom)).toFixed(2)));
}

/** The split with someone added, or changed if they're on it already. */
export function withPerson(draft: Draft, person: Person): Draft {
  if (draft.people.some(({ id }) => id === person.id)) return { ...draft, people: draft.people.map((one) => (one.id === person.id ? person : one)) };
  // Without a bill, whoever is there has a part in it
  const items = draft.no_bill ? draft.items.map((item) => ({ ...item, had: step(item.had, person.id, 1, item.quantity) })) : draft.items;
  return { ...draft, people: [...draft.people, person], items };
}

export function withoutPerson(draft: Draft, id: string): Draft {
  return {
    ...draft,
    people: draft.people.filter((one) => one.id !== id),
    paid_by: draft.paid_by === id ? null : draft.paid_by,
    items: draft.items.map((item) => ({ ...item, had: takeOff(item.had, id, item.quantity) })),
    // Something that was only theirs goes with them, since nobody listed means everyone
    extras: draft.extras.filter((extra) => extra.people.join() !== id).map((extra) => ({ ...extra, people: extra.people.filter((one) => one !== id) })),
  };
}

/** Whether the lines on a scanned bill come to its total, and what to do about it. */
export function howItAddsUp({ draft, sums }: View) {
  const isEmpty = !draft.items.length;
  const lines = `These add up to ${rupees(sums.lines_total)}`;
  const isOff = !isEmpty && draft.total !== null && draft.total !== sums.lines_total;
  if (isEmpty) return { isEmpty, isOff, text: "Add what’s on the bill", detail: "" };
  if (isOff) return { isEmpty, isOff, text: `${lines}, but the bill says ${rupees(draft.total ?? 0)}`, detail: "Look for a line that’s missing or misread, and tap it." };
  return { isEmpty, isOff, text: draft.total === null ? lines : "It adds up", detail: "Tap anything that’s wrong to fix it." };
}

/** Whether what Home's microphone brought back is something to look at, not only words. */
export const hasCard = ({ answer, payback, group }: HomeReply) => !!(answer || payback || group);

/** The button that agrees to it. */
export function agreeing({ kind, answer }: HomeReply): string {
  if (kind === "answer") return `Remind ${answer?.friend?.name ?? "them"}`;
  return kind === "group" ? "Make the group" : "Save";
}

export function afterPaying(left: number): string {
  if (left === 0) return "That clears everything";
  return left > 0 ? `${rupees(left)} is left after this` : `${rupees(-left)} more than was owed`;
}
