import assert from "node:assert/strict";
import { test } from "node:test";

import { whatChanged, whatTheyHad, whoHad } from "./names.ts";
import type { Draft, Extra, Item } from "./server.ts";
import type { Had } from "./units.ts";

const people = ["me", "p2", "p3", "p4"].map((id, i) => ({
  ...{ id, name: ["Me", "Rahul", "Priya", "Karan"][i] ?? "", face: null, colour: i + 1, friend: null },
}));
const dish = (quantity: number, had: Had): Item => ({
  ...{ id: "i1", name: "Butter Naan", quantity, amount: 240_00, had, pieces: {}, fixed: {} },
});
const extra = (kind: Extra["kind"], size: Partial<Extra>, printed = false): Extra => ({
  ...{ id: "x1", kind, name: "Offer", amount: null, percent: null, up_to: null, equally: false, people: [], printed },
  ...size,
});
const bill = (changes: Partial<Draft>): Draft => ({
  ...{ place: "", people, items: [], extras: [], total: null, paid: null, paid_by: null },
  ...{ no_bill: false, category: "food", day: null, group: null },
  ...changes,
});

test("says who had a dish", () => {
  const cases: [number, Had, string][] = [
    [1, {}, ""],
    [1, { p2: "1" }, "Rahul"],
    [1, { p2: "1/2" }, "Rahul ½, ½ left"],
    [1, { me: "1/2", p3: "1/2" }, "You, Priya, half each"],
    [1, { me: "1/3", p2: "2/3" }, "You ⅓, Rahul ⅔"],
    [1, { me: "1/4", p2: "1/4", p3: "1/4", p4: "1/4" }, "Everyone"],
    [4, { p2: "4" }, "Rahul 4"],
    [4, { p2: "2" }, "Rahul 2, 2 left"],
    [4, { me: "1", p2: "2", p3: "1" }, "Rahul 2, others 1"],
    [3, { me: "1", p2: "1", p4: "1" }, "You, Rahul, Karan, 1 each"],
    [4, { me: "1", p2: "1", p3: "1", p4: "1" }, "Everyone, 1 each"],
    [9, { me: "1", p2: "2", p3: "2", p4: "4" }, "4 people"],
    [2, { me: "2", p2: "1" }, "You 2, Rahul 1"],
  ];
  for (const [quantity, had, words] of cases) assert.equal(whoHad(dish(quantity, had), people), words);
});

test("says what someone had", () => {
  const items = [
    { ...dish(1, { p2: "1/2" }), name: "Dal Makhani" },
    { ...dish(4, { p2: "2", me: "2" }) },
    { ...dish(1, { me: "1" }), name: "Coke" },
    { ...dish(1, { p2: "1/4" }), name: "Paneer Tikka" },
  ];
  assert.equal(whatTheyHad("p2", bill({ items })), "Half the Dal Makhani, 2 Butter Naan, Paneer Tikka");
});

test("says why the total isn't the printed one", () => {
  const off = extra("discount", { percent: "20" });
  const back = extra("cashback", { amount: 50_00 });
  const tip = extra("tip", { amount: 100_00 });
  assert.equal(whatChanged(bill({ extras: [extra("charge", { amount: 80_00 }, true), off] })), "after 20% off");
  assert.equal(whatChanged(bill({ extras: [off, back, tip] })), "after 20% off and ₹50 cashback, plus ₹100 tip");
});
