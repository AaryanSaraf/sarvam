import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { color, khata } from "../tokens";
import { Words } from "./Words";

export type Cover = "red" | "blue" | "green";

/** A group, drawn as the cloth-bound ledger a shopkeeper keeps. */
export function Khata({ name, cover, width }: { name: string; cover: Cover; width: number }) {
  const height = (width * 191) / 165;
  const { cover: cloth, spine, stitch } = khata[cover];
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox="0 0 165 191">
        <Path d="M12 6h143a6 6 0 0 1 6 6v171a6 6 0 0 1-6 6H12z" fill={khata.pages} />
        <Path d="M12 2h139a7 7 0 0 1 7 7v170a7 7 0 0 1-7 7H12A10 10 0 0 1 2 176V12A10 10 0 0 1 12 2z" fill={cloth} />
        <Path d="M12 2h10v184H12A10 10 0 0 1 2 176V12A10 10 0 0 1 12 2z" fill={spine} />
        <Rect x={31} y={11} width={118} height={166} rx={3} fill="none" stroke={stitch} strokeWidth={1.8} strokeDasharray="6 5" />
        <Path d="M31 151l15 26M149 151l-15 26M31 37l15-26M149 37l-15-26" fill="none" stroke={stitch} strokeWidth={1.8} strokeDasharray="6 5" />
        <Path d="M2 128h156" stroke={color.brand} strokeWidth={3.5} />
        <Path
          d="M122 128c-9-14-20-9-14-1 4 4 10 3 14 1zM122 128c7-15 20-11 15-2-3 4-10 4-15 2zM121 129l-8 24M123 129l9 21"
          fill="none"
          stroke={color.brand}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: "24%",
          right: "15%",
          top: "25%",
          backgroundColor: khata.label,
          borderRadius: 4,
          paddingTop: 9,
          paddingHorizontal: 6,
          paddingBottom: 7,
        }}
      >
        <Words size={18} line={21} weight={700} tone={khata.ink} numberOfLines={2} style={{ textAlign: "center" }}>
          {name}
        </Words>
      </View>
    </View>
  );
}
