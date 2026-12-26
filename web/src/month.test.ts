import { expect, test } from "vitest";
import { addMonths, daysIn, type Entry, inMonth, received, spent, spentByCategory, spentByDay } from "./month";

const december = { year: 2026, month: 12 };
const entry = (over: Partial<Entry>): Entry => ({
  id: "1",
  kind: "expense",
  name: "Chai",
  category: "Food",
  account: "Cash",
  date: "2026-12-25",
  amount: 20_00,
  ...over,
});

test("a shared bill counts only your share as spending", () => {
  expect(spent([entry({ amount: 67_00 }), entry({ amount: 1000_00, share: 110_00 })])).toBe(177_00);
});

test("money in is not spending", () => {
  const salary = entry({ kind: "income", amount: 500_00 });
  expect(spent([salary])).toBe(0);
  expect(received([salary, entry({})])).toBe(500_00);
});

test("days add up to the month, and other months are left out", () => {
  const entries = [entry({}), entry({ amount: 5_50 }), entry({ date: "2026-12-01" }), entry({ date: "2026-11-25" })];
  const days = spentByDay(entries, december);
  expect(days).toHaveLength(31);
  expect(days[24]).toBe(25_50);
  expect(days.reduce((a, b) => a + b, 0)).toBe(spent(inMonth(entries, december)));
});

test("months roll over the year", () => {
  expect(addMonths(december, 1)).toEqual({ year: 2027, month: 1 });
  expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  expect(daysIn({ year: 2028, month: 2 })).toBe(29);
});

test("small categories fold into Other without losing money", () => {
  const entries = ["A", "B", "C"].map((category, i) => entry({ category, amount: (3 - i) * 100 }));
  expect(spentByCategory(entries, 1)).toEqual([
    { category: "A", amount: 300 },
    { category: "Other", amount: 300 },
  ]);
});
