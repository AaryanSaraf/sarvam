import { Text, type TextProps, type TextStyle } from "react-native";

import { runs } from "./scripts";
import { color } from "./tokens";

type Weight = 400 | 600 | 700;
type Props = Omit<TextProps, "children" | "style"> & {
  children: string;
  size?: number;
  weight?: Weight;
  style?: Omit<TextStyle, "fontFamily" | "fontWeight" | "fontSize">;
};

/** Text in any script we support, each part in its own Anek font. */
export function Words({ children, size = 17, weight = 400, style, ...rest }: Props) {
  return (
    <Text {...rest} style={[{ fontSize: size, lineHeight: size * 1.45, color: color.text }, style]}>
      {runs(children).map(({ font, text }, i) => (
        <Text key={i} style={{ fontFamily: font, fontWeight: weight }}>
          {text}
        </Text>
      ))}
    </Text>
  );
}

/** Money: bold and slightly wide, with digits that line up. */
export function Amount({ children, size = 17 }: { children: string; size?: number }) {
  return (
    <Text
      style={{
        fontFamily: "Anek Latin Wide",
        fontWeight: 700,
        fontVariant: ["tabular-nums"],
        fontSize: size,
        lineHeight: size * 1.3,
        color: color.text,
      }}
    >
      {children}
    </Text>
  );
}
