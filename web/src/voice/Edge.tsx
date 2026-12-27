import { useEffect, useRef } from "react";

const STEP = 3;

/** Speech is quick and sharp. PaiSay's own voice is drawn slower, so the two never look alike. */
const shapes = {
  you: { wave: (at: number) => Math.sin(at * 0.62) * 0.72 + Math.sin(at * 0.23) * 0.28, follows: 0.3 },
  paisay: { wave: (at: number) => Math.sin(at * 0.16) * 0.7 + Math.sin(at * 0.071 + 1) * 0.3, follows: 0.06 },
};

/** The top edge of the voice panel. It is the sound itself, and lies flat when nobody is talking. */
export function VoiceEdge({ sound, whose }: { sound: AnalyserNode | undefined; whose: keyof typeof shapes }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef<number[]>([]);
  const drawn = useRef(0);

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const samples = sound && new Float32Array(sound.fftSize);
    const { wave, follows } = shapes[whose];
    let frame = 0;

    function draw() {
      if (!element || !pen) return;
      const { clientWidth: width, clientHeight: height } = element;
      const scale = devicePixelRatio;
      if (element.width !== Math.round(width * scale)) {
        element.width = Math.round(width * scale);
        element.height = Math.round(height * scale);
      }
      let level = 0;
      if (sound && samples && !still) {
        sound.getFloatTimeDomainData(samples);
        level = Math.min(Math.sqrt(samples.reduce((all, sample) => all + sample * sample, 0) / samples.length) * 7, 1);
      }
      // Moves a little of the way each time, because sound jumps about too much to draw as it is
      const last = levels.current[0] ?? 0;
      levels.current = [last + (level - last) * follows, ...levels.current].slice(0, Math.ceil(width / STEP) + 1);
      drawn.current++;

      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.fillStyle = getComputedStyle(element).color;
      pen.beginPath();
      pen.moveTo(width, height);
      const middle = height / 2;
      for (let i = 0; i * STEP <= width + STEP; i++) {
        // Tied to when it was heard, so the shape travels instead of wobbling in place
        pen.lineTo(width - i * STEP, middle - wave(drawn.current - i) * (levels.current[i] ?? 0) * (middle - 2));
      }
      pen.lineTo(0, height);
      pen.fill();
      if (sound || levels.current.some((one) => one > 0.01)) frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sound, whose]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 bottom-full -mb-px h-13 w-full ${whose === "you" ? "text-brand" : "text-voice"}`}
    />
  );
}
