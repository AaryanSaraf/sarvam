import assert from "node:assert/strict";
import { test } from "node:test";

import { left, shareEqually, show, step, takeOff } from "./units.ts";

test("shows shares the way people write them", () => {
  const cases = { "2": "2", "1/3": "⅓", "3/2": "1½", "5/7": "5/7", "9/7": "1 2/7", "333/1000": "0.33" };
  for (const [units, shown] of Object.entries(cases)) assert.equal(show(units), shown);
});

test("counts what nobody has taken", () => {
  assert.equal(left({}, 4), "4");
  assert.equal(left({ a: "1/3", b: "1/3", c: "1/3" }, 1), "0");
  assert.equal(left({ a: "3", b: "2" }, 4), "-1");
  assert.equal(left({ a: "1/2", b: "2" }, 2), "-1/2");
});

test("shares equally, to an exact fraction", () => {
  assert.deepEqual(shareEqually(["a", "b", "c"], 1), { a: "1/3", b: "1/3", c: "1/3" });
  assert.deepEqual(shareEqually(["a", "b"], 4), { a: "2", b: "2" });
});

test("of several, a step is a whole one", () => {
  assert.deepEqual(step({}, "a", 1, 4), { a: "1" });
  assert.deepEqual(step({ a: "3/2" }, "a", 1, 4), { a: "2" });
  assert.deepEqual(step({ a: "3/2" }, "a", -1, 4), { a: "1" });
  assert.deepEqual(step({ a: "1", b: "2" }, "a", -1, 4), { b: "2" });
});

test("of one plate, a step is a bigger or smaller helping", () => {
  assert.deepEqual(step({}, "a", 1, 1), { a: "1" });
  assert.deepEqual(step({ a: "1" }, "b", 1, 1), { a: "1/2", b: "1/2" });
  assert.deepEqual(step({ a: "1/2", b: "1/2" }, "b", 1, 1), { a: "1/3", b: "2/3" });
  assert.deepEqual(step({ a: "1/3", b: "2/3" }, "a", -1, 1), { b: "1" });
  assert.deepEqual(step({ a: "1" }, "a", -1, 1), {});
});

test("someone who wasn't there leaves their part of a shared plate to the others", () => {
  assert.deepEqual(takeOff({ a: "1/2", b: "1/2" }, "b", 1), { a: "1" });
  assert.deepEqual(takeOff({ a: "1/4", b: "1/2", c: "1/4" }, "c", 1), { a: "1/3", b: "2/3" });
  assert.deepEqual(takeOff({ a: "2", b: "1" }, "b", 4), { a: "2" });
  assert.deepEqual(takeOff({ a: "1" }, "a", 1), {});
});
