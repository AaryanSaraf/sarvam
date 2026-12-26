import { useEffect, useRef } from "react";

const STEP = 3;

/** The rule above the microphone. Sound moves it, and it settles flat again afterwards. */
export function VoiceLine({ sound }: { sound: AnalyserNode | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef<number[]>([]);
  const drawn = useRef(0);

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const samples = sound && new Float32Array(sound.fftSize);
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
      const count = Math.ceil(width / STEP) + 1;
      levels.current = [level, ...levels.current].slice(0, count);
      drawn.current++;

      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, width, height);
      if (!sound && levels.current.every((one) => one < 0.01)) return;
      pen.strokeStyle = getComputedStyle(element).color;
      pen.lineWidth = 2;
      pen.lineJoin = "round";
      pen.beginPath();
      levels.current.forEach((one, i) => {
        // Tied to when it was heard, so the shape travels instead of wobbling in place
        const at = drawn.current - i;
        const wave = Math.sin(at * 0.5) * 0.7 + Math.sin(at * 0.21) * 0.3;
        pen.lineTo(width - i * STEP, height / 2 + wave * one * (height / 2 - 2));
      });
      pen.lineTo(0, height / 2);
      pen.stroke();
      frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sound]);

  return (
    <div className="relative h-px bg-line" aria-hidden="true">
      <canvas
        ref={canvas}
        className={`absolute inset-x-0 -top-6 h-12 w-full ${sound ? "bg-linear-to-b from-transparent to-background to-35%" : ""}`}
      />
    </div>
  );
}
