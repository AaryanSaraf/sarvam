/* Turns the microphone's sound into what the server listens to: 16 kHz, 16-bit, one channel,
   a tenth of a second at a time. Its own file because browsers load these separately. */
const RATE = 16000;

registerProcessor(
  "microphone",
  class extends AudioWorkletProcessor {
    step = sampleRate / RATE;
    due = this.step;
    at = 0;
    sum = 0;
    count = 0;
    last = 0;
    chunk = new Int16Array(RATE / 10);
    filled = 0;

    process([input]) {
      for (const sample of input[0] ?? []) {
        this.sum += sample;
        this.count += 1;
        this.at += 1;
        // Averaging everything since the last one also keeps out sound too high for 16 kHz
        while (this.at >= this.due) {
          if (this.count) this.last = this.sum / this.count;
          this.sum = this.count = 0;
          this.due += this.step;
          this.add(this.last);
        }
      }
      return true;
    }

    add(sample) {
      this.chunk[this.filled++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.filled === this.chunk.length) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new Int16Array(RATE / 10);
        this.filled = 0;
      }
    }
  },
);
