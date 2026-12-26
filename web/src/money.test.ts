import { expect, test } from "vitest";
import { forField, rupees, toPaise } from "./money";

test("groups digits the Indian way", () => {
  expect(rupees(1_56_125_00)).toBe("₹1,56,125");
});

test("shows paise only when there are some", () => {
  expect(rupees(20_00)).toBe("₹20");
  expect(rupees(20_50)).toBe("₹20.50");
});

test("handles zero and money owed", () => {
  expect(rupees(0)).toBe("₹0");
  expect(rupees(-1350_00)).toBe("-₹1,350");
});

test("reads amounts people type", () => {
  expect(toPaise("₹1,169.50")).toBe(1169_50);
  expect(toPaise(" 20 ")).toBe(20_00);
  expect(toPaise("19.99")).toBe(19_99);
  for (const typed of ["", ".", "ten", "-5", "1.234", "1e5"]) expect(toPaise(typed)).toBeUndefined();
});

test("an amount survives being shown in a field", () => {
  for (const paise of [0, 5, 20_00, 1169_50, 99_999_99]) expect(toPaise(forField(paise))).toBe(paise);
});
