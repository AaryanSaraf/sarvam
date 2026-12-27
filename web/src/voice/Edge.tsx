import { type RefObject, useEffect, useRef } from "react";

/** How far the sound moves along the edge with every frame. */
const steps = { top: 3, left: 5 };

/** Speech is quick and sharp. PaiSay's own voice is drawn slower, so the two never look alike. */
const shapes = {
  you: { wave: (at: number) => Math.sin(at * 0.62) * 0.72 + Math.sin(at * 0.23) * 0.28, follows: 0.3 },
  paisay: { wave: (at: number) => Math.sin(at * 0.16) * 0.7 + Math.sin(at * 0.071 + 1) * 0.3, follows: 0.06 },
};

type Props = {
  level: RefObject<number>;
  whose: keyof typeof shapes;
  /** Whether anybody can be heard now. */
  moving: boolean;
  /** The side of the panel that faces the page. */
  side: "top" | "left";
};

/** The edge of the voice panel. It is the sound itself, and lies flat when nobody is talking. */
export function Edge({ level, whose, moving, side }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef<number[]>([]);
  const drawn = useRef(0);

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { wave, follows } = shapes[whose];
    const step = steps[side];
    let frame = 0;

    function draw() {
      if (!element || !pen) return;
      const scale = devicePixelRatio;
      const [width, height] = [Math.round(element.clientWidth * scale), Math.round(element.clientHeight * scale)];
      if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
      // Drawn as the top edge. The left one is the same with across and down swapped, so it goes up from the microphone
      const [long, deep] = side === "top" ? [element.clientWidth, element.clientHeight] : [element.clientHeight, element.clientWidth];
      if (side === "top") pen.setTransform(scale, 0, 0, scale, 0, 0);
      else pen.setTransform(0, scale, scale, 0, 0, 0);

      // Moves a little of the way each time, because sound jumps about too much to draw as it is
      const last = levels.current[0] ?? 0;
      const now = moving && !still ? level.current : 0;
      levels.current = [last + (now - last) * follows, ...levels.current].slice(0, Math.ceil(long / step) + 1);
      drawn.current++;

      pen.clearRect(0, 0, long, deep);
      pen.fillStyle = getComputedStyle(element).color;
      pen.beginPath();
      pen.moveTo(long, deep);
      const middle = deep / 2;
      for (let i = 0; i * step <= long + step; i++) {
        // Tied to when it was heard, so the shape travels instead of wobbling in place
        pen.lineTo(long - i * step, middle - wave(drawn.current - i) * (levels.current[i] ?? 0) * (middle - 2));
      }
      pen.lineTo(0, deep);
      pen.fill();
      if (moving || levels.current.some((one) => one > 0.01)) frame = requestAnimationFrame(draw);
    }
    draw();
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      draw();
    });
    resized.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  }, [level, whose, moving, side]);

  // Beside the page it lies on the panel's own edge. Above the panel there's text, so it goes over that
  const place = side === "top" ? "inset-x-0 bottom-full -mb-px h-13 w-full" : "inset-y-0 left-0 h-full w-13 -translate-x-1/2";
  return <canvas ref={canvas} aria-hidden="true" className={`pointer-events-none absolute ${place} ${whose === "you" ? "text-brand" : "text-voice"}`} />;
}
