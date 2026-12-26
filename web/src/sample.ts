import type { Entry } from "./month";

// Made-up data, so screens can be checked before the server stores entries.
export const today = "2026-12-26";

type Line = [date: string, name: string, category: string, account: string, rupees: number, shared?: { group: string; share: number }];

const lines: Line[] = [
  ["2026-12-26", "Filter coffee", "Food", "Cash", 40],
  ["2026-12-26", "Metro card", "Transport", "HDFC Bank", 200],
  ["2026-12-25", "Christmas lunch", "Food", "HDFC Bank", 3200, { group: "Friday dinners", share: 800 }],
  ["2026-12-25", "Auto to Indiranagar", "Transport", "Cash", 180],
  ["2026-12-24", "Kirana store", "Groceries", "HDFC Bank", 645],
  ["2026-12-23", "Kurta for Amma", "Shopping", "HDFC Bank", 1450],
  ["2026-12-22", "Biryani", "Food", "HDFC Bank", 320],
  ["2026-12-21", "Vegetables", "Groceries", "Cash", 210],
  ["2026-12-20", "Movie tickets", "Fun", "HDFC Bank", 1200, { group: "Friday dinners", share: 300 }],
  ["2026-12-19", "Auto", "Transport", "Cash", 120],
  ["2026-12-18", "Electricity", "Bills", "HDFC Bank", 1860, { group: "Flat 402", share: 620 }],
  ["2026-12-17", "Chai and samosa", "Food", "Cash", 60],
  ["2026-12-16", "Medicines", "Health", "HDFC Bank", 385],
  ["2026-12-14", "Kirana store", "Groceries", "HDFC Bank", 780],
  ["2026-12-13", "Dosa breakfast", "Food", "HDFC Bank", 260],
  ["2026-12-12", "Running shoes", "Shopping", "HDFC Bank", 1799],
  ["2026-12-11", "Auto", "Transport", "Cash", 150],
  ["2026-12-10", "Phone recharge", "Bills", "HDFC Bank", 299],
  ["2026-12-09", "Thali", "Food", "HDFC Bank", 180],
  ["2026-12-07", "Vegetables", "Groceries", "Cash", 240],
  ["2026-12-06", "Dinner", "Food", "HDFC Bank", 540],
  ["2026-12-05", "Cab to airport", "Transport", "HDFC Bank", 860],
  ["2026-12-03", "Kirana store", "Groceries", "HDFC Bank", 920],
  ["2026-12-02", "Haircut", "Health", "Cash", 250],
  ["2026-12-01", "Chai", "Food", "Cash", 30],
  ["2026-11-30", "Rent", "Bills", "HDFC Bank", 8500],
  ["2026-11-24", "Kirana store", "Groceries", "HDFC Bank", 1130],
  ["2026-11-18", "Train to Mysuru", "Transport", "HDFC Bank", 640],
  ["2026-11-14", "Dinner", "Food", "HDFC Bank", 890],
  ["2026-11-08", "Diwali sweets", "Food", "HDFC Bank", 1500],
  ["2026-11-03", "Vegetables", "Groceries", "Cash", 260],
];

export const entries: Entry[] = [
  ...lines.map(([date, name, category, account, rupees, shared], i): Entry => ({
    id: `sample-${i}`,
    kind: "expense",
    name,
    category,
    account,
    date,
    amount: rupees * 100,
    ...(shared && { group: shared.group, share: shared.share * 100 }),
  })),
  ...["2026-12-01", "2026-11-01"].map((date): Entry => ({
    id: `salary-${date}`,
    kind: "income",
    name: "Salary",
    category: "Salary",
    account: "HDFC Bank",
    date,
    amount: 42_000_00,
  })),
];

export const accounts = [
  { name: "HDFC Bank", kind: "Bank", balance: 58_240_00 },
  { name: "Cash", kind: "Cash", balance: 1_310_00 },
];

/** Positive when the group owes you, negative when you owe. */
export const groups = [
  { name: "Friday dinners", people: ["Priya", "Riya", "Kabir"], balance: 1_350_00 },
  { name: "Flat 402", people: ["Meera", "Dev"], balance: -480_00 },
];

export const due = [
  { name: "Rent", date: "2026-12-30", amount: 8_500_00 },
  { name: "Wi-Fi", date: "2027-01-02", amount: 799_00 },
];

export const goal = { name: "New laptop", saved: 36_000_00, target: 90_000_00, by: "2027-06-30" };
