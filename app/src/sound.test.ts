import assert from "node:assert/strict";
import { test } from "node:test";

import { forServer, loudness } from "./sound.ts";

function sent(samples: Int16Array, rate: number, pieces = 1) {
  const out: Int16Array[] = [];
  const sound = forServer((chunk) => out.push(chunk));
  const size = Math.ceil(samples.length / pieces);
  for (let i = 0; i < samples.length; i += size) sound.add(samples.subarray(i, i + size), rate);
  sound.finish();
  return out;
}

test("sound already at 16 kHz goes through unchanged, in tenths of a second", () => {
  const samples = Int16Array.from({ length: 4000 }, (_, i) => (i % 2000) - 1000);
  const out = sent(samples, 16000, 7);
  assert.deepEqual(out.map((chunk) => chunk.length), [1600, 1600, 800]);
  assert.deepEqual(out.flatMap((chunk) => [...chunk]), [...samples]);
});

test("a second at any rate stays a second", () => {
  for (const rate of [8000, 44100, 48000]) {
    const length = sent(new Int16Array(rate).fill(500), rate, 13).reduce((sum, chunk) => sum + chunk.length, 0);
    assert.ok(Math.abs(length - 16000) <= 2, `${rate}: ${length}`);
  }
});

test("48 kHz is averaged down, three to one", () => {
  assert.deepEqual([...(sent(Int16Array.from([10, 20, 30, 40, 50, 60]), 48000)[0] ?? [])], [20, 50]);
});

test("loudness", () => {
  assert.equal(loudness(new Int16Array(100)), 0);
  assert.equal(loudness(new Int16Array(0)), 0);
  assert.equal(loudness(new Int16Array(100).fill(16384)), 0.5);
});
