import assert from "node:assert/strict";
import { test } from "node:test";

import { forField, rupees, toPaise } from "./money.ts";

test("writes rupees the Indian way", () => {
  const cases: [number, string][] = [
    [0, "₹0"],
    [5, "₹0.05"],
    [150_00, "₹150"],
    [157_50, "₹157.50"],
    [4710_00, "₹4,710"],
    [100000_00, "₹1,00,000"],
    [12345678_90, "₹1,23,45,678.90"],
    [-380_00, "-₹380"],
  ];
  for (const [paise, text] of cases) assert.equal(rupees(paise), text);
});

test("agrees with the phone's own formatting", () => {
  const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  for (const amount of [1, 999, 1000, 99999, 100000, 1000000, 9999999, 10000000, 100000000])
    assert.equal(rupees(amount * 100), whole.format(amount));
});

test("reads what people type as an amount", () => {
  assert.equal(toPaise("₹1,169.50"), 1169_50);
  assert.equal(toPaise(".5"), 50);
  for (const wrong of ["", "ten", "1.234", "-5", "1.2.3"]) assert.equal(toPaise(wrong), undefined);
  assert.equal(forField(1169_50), "1169.50");
  assert.equal(forField(240_00), "240");
});
