export type Entry = {
  id: string;
  kind: "expense" | "income";
  name: string;
  category: string;
  account: string;
  /** Local date, YYYY-MM-DD */
  date: string;
  /** What left or reached the account, in paise */
  amount: number;
  /** Your part of a shared bill, in paise. Without it, all of the amount is yours. */
  share?: number;
  group?: string;
};

/** Month is 1 to 12. */
export type Month = { year: number; month: number };

export function monthOf(date: string): Month {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function addMonths({ year, month }: Month, by: number): Month {
  const at = year * 12 + (month - 1) + by;
  return { year: Math.floor(at / 12), month: (at % 12) + 1 };
}

export function daysIn({ year, month }: Month): number {
  return new Date(year, month, 0).getDate();
}

export function monthName({ year, month }: Month): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long" });
}

export function inMonth(entries: Entry[], { year, month }: Month): Entry[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return entries.filter((entry) => entry.date.startsWith(prefix));
}

/** Only your share counts as spending. The rest of a shared bill is money owed to you. */
export function spent(entries: Entry[]): number {
  return entries.reduce((sum, e) => (e.kind === "expense" ? sum + (e.share ?? e.amount) : sum), 0);
}

export function received(entries: Entry[]): number {
  return entries.reduce((sum, e) => (e.kind === "income" ? sum + e.amount : sum), 0);
}

/** One total per day of the month. Index 0 is the 1st. */
export function spentByDay(entries: Entry[], month: Month): number[] {
  const days = Array.from({ length: daysIn(month) }, () => 0);
  for (const entry of inMonth(entries, month)) {
    const day = Number(entry.date.slice(8, 10)) - 1;
    days[day] = (days[day] ?? 0) + spent([entry]);
  }
  return days;
}

/** Largest first. Anything past `keep` categories is added up as Other. */
export function spentByCategory(entries: Entry[], keep = 4): { category: string; amount: number }[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    const amount = spent([entry]);
    if (amount > 0) totals.set(entry.category, (totals.get(entry.category) ?? 0) + amount);
  }
  const sorted = [...totals].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  if (sorted.length <= keep) return sorted;
  const rest = sorted.slice(keep).reduce((sum, c) => sum + c.amount, 0);
  return [...sorted.slice(0, keep), { category: "Other", amount: rest }];
}
