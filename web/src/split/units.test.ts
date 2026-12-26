import { expect, test } from "vitest";
import { left, shareEqually, show, step, takeOff } from "./units";

test("shows shares the way people write them", () => {
  const cases = { "2": "2", "1/3": "⅓", "3/2": "1½", "5/7": "5/7", "9/7": "1 2/7", "333/1000": "0.33" };
  for (const [units, shown] of Object.entries(cases)) expect(show(units)).toBe(shown);
});

test("counts what nobody has taken", () => {
  expect(left({}, 4)).toBe("4");
  expect(left({ a: "1/3", b: "1/3", c: "1/3" }, 1)).toBe("0");
  expect(left({ a: "3", b: "2" }, 4)).toBe("-1");
  expect(left({ a: "1/2", b: "2" }, 2)).toBe("-1/2");
});

test("shares equally, to an exact fraction", () => {
  expect(shareEqually(["a", "b", "c"], 1)).toEqual({ a: "1/3", b: "1/3", c: "1/3" });
  expect(shareEqually(["a", "b"], 4)).toEqual({ a: "2", b: "2" });
});

test("of several, a step is a whole one", () => {
  expect(step({}, "a", 1, 4)).toEqual({ a: "1" });
  expect(step({ a: "3/2" }, "a", 1, 4)).toEqual({ a: "2" });
  expect(step({ a: "3/2" }, "a", -1, 4)).toEqual({ a: "1" });
  expect(step({ a: "1", b: "2" }, "a", -1, 4)).toEqual({ b: "2" });
});

test("of one plate, a step is a bigger or smaller helping", () => {
  expect(step({}, "a", 1, 1)).toEqual({ a: "1" });
  expect(step({ a: "1" }, "b", 1, 1)).toEqual({ a: "1/2", b: "1/2" });
  expect(step({ a: "1/2", b: "1/2" }, "b", 1, 1)).toEqual({ a: "1/3", b: "2/3" });
  expect(step({ a: "1/3", b: "2/3" }, "a", -1, 1)).toEqual({ b: "1" });
  expect(step({ a: "1" }, "a", -1, 1)).toEqual({});
});

test("someone who wasn't there leaves their part of a shared plate to the others", () => {
  expect(takeOff({ a: "1/2", b: "1/2" }, "b", 1)).toEqual({ a: "1" });
  expect(takeOff({ a: "1/4", b: "1/2", c: "1/4" }, "c", 1)).toEqual({ a: "1/3", b: "2/3" });
  expect(takeOff({ a: "2", b: "1" }, "b", 4)).toEqual({ a: "2" });
  expect(takeOff({ a: "1" }, "a", 1)).toEqual({});
  expect(takeOff({ a: "1" }, "b", 1)).toEqual({ a: "1" });
});
