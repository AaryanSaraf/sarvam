const RATE = 16000;
const CHUNK = RATE / 10;

/** Turns sound at any rate into what the server listens to: 16 kHz, 16-bit, a tenth of a second at a time. */
export function forServer(send: (chunk: Int16Array<ArrayBuffer>) => void) {
  let at = 0;
  let due = 0;
  let sum = 0;
  let count = 0;
  let last = 0;
  let chunk = new Int16Array(CHUNK);
  let filled = 0;

  return {
    add(samples: Int16Array, rate: number) {
      const step = rate / RATE;
      due ||= step;
      for (const sample of samples) {
        sum += sample;
        count += 1;
        at += 1;
        // Averaging everything since the last one also keeps out sound too high for 16 kHz
        while (at >= due) {
          if (count) last = sum / count;
          sum = count = 0;
          due += step;
          chunk[filled++] = last;
          if (filled === CHUNK) {
            send(chunk);
            chunk = new Int16Array(CHUNK);
            filled = 0;
          }
        }
      }
    },
    /** Sends what's left, so the last word isn't cut short. */
    finish() {
      if (filled) send(chunk.slice(0, filled));
      filled = 0;
    },
  };
}

/** How loud it is, from 0 to 1. */
export function loudness(samples: Int16Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return samples.length ? Math.sqrt(sum / samples.length) / 32768 : 0;
}
