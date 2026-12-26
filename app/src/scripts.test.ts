import assert from "node:assert/strict";
import { test } from "node:test";

import { runs } from "./scripts.ts";

test("cuts a mixed sentence where the script changes", () => {
  assert.deepEqual(runs("नान Rahul ने"), [
    { font: "Anek Devanagari", text: "नान" },
    { font: "Anek Latin", text: " Rahul " },
    { font: "Anek Devanagari", text: "ने" },
  ]);
});

test("keeps the marks that shape a letter, and the full stop, with their word", () => {
  assert.equal(runs("రాహుల్\u200cది").length, 1);
  assert.equal(runs("বিরিয়ানি।").length, 1);
});

test("loses nothing, in every script", () => {
  const text = "Aa ₹1,240 दो দুই ਦੋ બે ଦୁଇ இரண்டு రెండు ಎರಡು രണ്ട് 🙂";
  assert.equal(runs(text).map((run) => run.text).join(""), text);
  assert.equal(new Set(runs(text).map((run) => run.font)).size, 10);
});
