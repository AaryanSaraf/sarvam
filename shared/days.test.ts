import assert from "node:assert/strict";
import { test } from "node:test";

import { before, onDay, today } from "./days.ts";

const now = new Date("2026-12-27T04:00:00Z");

test("writes days the short way, with the year only when it's another one", () => {
  assert.equal(onDay("2026-12-26", now), "26 Dec");
  assert.equal(onDay("2025-01-03", now), "3 Jan 2025");
});

test("a day starts at midnight in India", () => {
  assert.equal(today(new Date("2026-12-26T18:29:00Z")), "2026-12-26");
  assert.equal(today(new Date("2026-12-26T18:30:00Z")), "2026-12-27");
  assert.equal(before("2027-01-01", 1), "2026-12-31");
});
