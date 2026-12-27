import { type RefObject, useEffect, useRef } from "react";
import { useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { color } from "../tokens";
import { useCalm } from "../ui/calm";

export const EDGE = 52;
const STEP = 3;

/** Speech is quick and sharp. PaiSay's own voice is drawn slower, so the two never look alike. */
const shapes = {
  you: { wave: (at: number) => Math.sin(at * 0.62) * 0.72 + Math.sin(at * 0.23) * 0.28, follows: 0.3, tone: "brand" },
  paisay: { wave: (at: number) => Math.sin(at * 0.16) * 0.7 + Math.sin(at * 0.071 + 1) * 0.3, follows: 0.06, tone: "voice" },
} as const;

/** The top edge of the voice panel. It is the sound itself, and lies flat when nobody is talking. */
export function Edge({ level, whose, moving }: { level: RefObject<number>; whose: keyof typeof shapes; moving: boolean }) {
  const { width } = useWindowDimensions();
  const calm = useCalm();
  const path = useRef<Path>(null);
  const levels = useRef<number[]>([]);
  const drawn = useRef(0);

  useEffect(() => {
    const { wave, follows } = shapes[whose];
    const most = Math.ceil(width / STEP) + 1;
    let frame = 0;
    function draw() {
      // Moves a little of the way each time, because sound jumps about too much to draw as it is
      const last = levels.current[0] ?? 0;
      const now = moving && !calm ? level.current : 0;
      levels.current = [last + (now - last) * follows, ...levels.current].slice(0, most);
      drawn.current++;
      path.current?.setNativeProps({ d: outline(width, levels.current, (i) => wave(drawn.current - i)) });
      if (moving || levels.current.some((one) => one > 0.01)) frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [level, moving, whose, width, calm]);

  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 1 - EDGE, height: EDGE }}>
      <Svg width={width} height={EDGE}>
        <Path ref={path} d={outline(width, [], () => 0)} fill={color[shapes[whose].tone]} />
      </Svg>
    </View>
  );
}

function outline(width: number, levels: number[], wave: (i: number) => number): string {
  const middle = EDGE / 2;
  let d = `M${width} ${EDGE}`;
  // Tied to when it was heard, so the shape travels instead of wobbling in place
  for (let i = 0; i * STEP <= width + STEP; i++)
    d += `L${width - i * STEP} ${(middle - wave(i) * (levels[i] ?? 0) * (middle - 2)).toFixed(1)}`;
  return `${d}L0 ${EDGE}Z`;
}
