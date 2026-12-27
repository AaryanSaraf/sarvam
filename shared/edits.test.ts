import assert from "node:assert/strict";
import { test } from "node:test";

import { dayChoices, withoutPerson, withPerson } from "./edits.ts";
import type { Draft, Extra } from "./server.ts";

const person = (id: string, name: string) => ({ id, name, face: null, colour: null, friend: null });
const cashback: Extra = { id: "x1", kind: "cashback", name: "Cashback", amount: 50_00, percent: null, up_to: null, equally: false, people: ["p2"], printed: false };
const draft: Draft = {
  ...{ place: "", people: [person("me", "Me"), person("p2", "Rahul")], extras: [cashback], total: null, paid: null },
  ...{ paid_by: "p2", no_bill: true, category: "food", day: null, group: null },
  items: [{ id: "i1", name: "Auto", quantity: 1, amount: 120_00, had: { me: "1/2", p2: "1/2" }, pieces: {}, fixed: {} }],
};

test("someone new gets a part of an expense without a bill, but none of a bill", () => {
  const priya = person("p3", "Priya");
  assert.deepEqual(withPerson(draft, priya).items[0]?.had, { me: "1/3", p2: "1/3", p3: "1/3" });
  assert.deepEqual(withPerson({ ...draft, no_bill: false }, priya).items, draft.items);
  assert.equal(withPerson(draft, person("p2", "Rahul K")).people[1]?.name, "Rahul K");
});

test("whoever leaves takes what was only theirs", () => {
  const left = withoutPerson(draft, "p2");
  assert.deepEqual([left.items[0]?.had, left.extras, left.paid_by], [{ me: "1" }, [], null]);
});

test("offers the last few days, and an older one it has already", () => {
  assert.deepEqual(Object.values(dayChoices("2026-12-01", "2026-12-27")), ["Today", "Yesterday", "25 Dec", "24 Dec", "23 Dec", "1 Dec"]);
});
