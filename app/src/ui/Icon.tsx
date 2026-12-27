import Svg, { Circle, Line, Path, Polyline, Rect } from "react-native-svg";

import { color } from "../tokens";
import { type IconName, icons } from "./icons";

const shapes = { path: Path, rect: Rect, circle: Circle, line: Line, polyline: Polyline };

export function Icon({ name, size = 24, tone = color.text, filled }: { name: IconName; size?: number; tone?: string; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? tone : "none"} stroke={tone} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {icons[name].map(([shape, props], i) => {
        const Shape = shapes[shape] as typeof Path;
        return <Shape key={i} {...(props as { d: string })} />;
      })}
    </Svg>
  );
}
