import { describe, expect, it } from "vitest";
import type { Draft, Extra } from "./api";
import { whatChanged, whatTheyHad, whoHad } from "./names";
import type { Had } from "./units";

const people = ["me", "p2", "p3", "p4"].map((id, i) => ({ id, name: ["Me", "Rahul", "Priya", "Karan"][i] ?? "", face: null }));
const dish = (quantity: number, had: Had) => ({ id: "i1", name: "Butter Naan", quantity, amount: 240_00, had });
const extra = (kind: Extra["kind"], size: Partial<Extra>, printed = false): Extra => ({
  ...{ id: "x1", kind, name: "Offer", amount: null, percent: null, up_to: null, equally: false, people: [], printed },
  ...size,
});
const bill = (changes: Partial<Draft>): Draft => ({
  ...{ place: "", people, items: [], extras: [], total: null, paid: null, paid_by: null },
  ...changes,
});

describe("who had a dish", () => {
  it.each<[number, Had, string]>([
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
  ])("%i, %o", (quantity, had, words) => {
    expect(whoHad(dish(quantity, had), people)).toBe(words);
  });
});

it("says what someone had", () => {
  const items = [
    { ...dish(1, { p2: "1/2" }), name: "Dal Makhani" },
    { ...dish(4, { p2: "2", me: "2" }) },
    { ...dish(1, { me: "1" }), name: "Coke" },
    { ...dish(1, { p2: "1/4" }), name: "Paneer Tikka" },
  ];
  expect(whatTheyHad("p2", bill({ items }))).toBe("Half the Dal Makhani, 2 Butter Naan, Paneer Tikka");
});

it("says why the total isn't the printed one", () => {
  const off = extra("discount", { percent: "20" });
  const back = extra("cashback", { amount: 50_00 });
  const tip = extra("tip", { amount: 100_00 });
  expect(whatChanged(bill({ extras: [extra("charge", { amount: 80_00 }, true), off] }))).toBe("after 20% off");
  expect(whatChanged(bill({ extras: [off, back, tip] }))).toBe("after 20% off and ₹50 cashback, plus ₹100 tip");
});
