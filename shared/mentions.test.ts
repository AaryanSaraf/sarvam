import assert from "node:assert/strict";
import { test } from "node:test";

import { mentioned, withNames } from "./mentions.ts";

const bill = ["Paneer Tikka", "Chicken Biryani", "Dal Makhani", "Butter Naan", "Coke", "Gulab Jamun"].map((name, i) => ({ id: `i${i + 1}`, name }));

test("points out the dish being talked about", () => {
  const cases: [string, string[]][] = [
    ["", []],
    ["dal मैंने और Priya ने आधी आधी", ["i3"]],
    ["Paneer सबने share किया", ["i1"]],
    ["biriyani Rahul की थी, cokes हम तीनों ने", ["i2", "i5"]],
    ["மத்தது எல்லாம் நான்", []],
  ];
  for (const [said, ids] of cases) assert.deepEqual(mentioned(said, bill), ids);
});

test("says nothing when a word could be two dishes, unless it was said in full", () => {
  const two = ["Butter Naan", "Garlic Naan", "Butter Chicken"].map((name, i) => ({ id: `i${i + 1}`, name }));
  assert.deepEqual(mentioned("naan Rahul ने खाया", two), []);
  assert.deepEqual(mentioned("butter naan Rahul ने खाया", two), ["i1"]);
  assert.deepEqual(mentioned("garlic wala mera", two), ["i2"]);
});

test("finds friends in what was said, with whatever hangs on to their name", () => {
  const said = "நான் 630 குடுத்தேன், Rahul-உம் Priya-வும் வந்தாங்க";
  assert.deepEqual(withNames(said, ["Priya", "Rahul"]), [
    { text: "நான் 630 குடுத்தேன், " },
    { text: "Rahul-உம்", who: "Rahul" },
    { text: " " },
    { text: "Priya-வும்", who: "Priya" },
    { text: " வந்தாங்க" },
  ]);
  assert.deepEqual(withNames("Taran और rahul", ["Tara", "Rahul"]), [{ text: "Taran और " }, { text: "rahul", who: "Rahul" }]);
  assert.deepEqual(withNames("कुछ नहीं", []), [{ text: "कुछ नहीं" }]);
});
