import { type ReactNode } from "react";
import { Text, type TextProps, type TextStyle } from "react-native";

import { runs } from "../scripts";
import { color } from "../tokens";

export type Weight = 400 | 600 | 700;
type Props = Omit<TextProps, "children" | "style"> & {
  children: string;
  size?: number;
  /** Line height. Left out, it's what reads well at that size. */
  line?: number;
  weight?: Weight;
  tone?: string;
  style?: Omit<TextStyle, "fontFamily" | "fontWeight" | "fontSize" | "lineHeight" | "color">;
};

/** Text in any script we support, each part in its own Anek font. */
export function Words({ children, size = 17, line = Math.round(size * 1.41), weight = 400, tone = color.text, style, ...rest }: Props) {
  return (
    <Text {...rest} style={[{ fontSize: size, lineHeight: line, color: tone }, style]}>
      {inScripts(children, weight)}
    </Text>
  );
}

/** For text with something else in it: pieces that go inside another Text. */
export function inScripts(text: string, weight: Weight): ReactNode {
  return runs(text).map(({ font, text }, i) => (
    <Text key={i} style={{ fontFamily: font, fontWeight: weight }}>
      {text}
    </Text>
  ));
}

/** Money: bold, with digits that line up. The big ones are slightly wide as well. */
export function Amount({ children, size = 17, line = Math.round(size * (size > 40 ? 1.08 : 1.25)), tone = color.text, wide, struck, style, ...rest }: Omit<Props, "weight"> & { wide?: boolean; struck?: boolean }) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit={wide}
      {...rest}
      style={[
        {
          fontFamily: wide ? "Anek Latin Wide" : "Anek Latin",
          fontWeight: struck ? 400 : 700,
          fontVariant: ["tabular-nums"],
          fontSize: size,
          lineHeight: line,
          letterSpacing: wide ? size * -0.025 : 0,
          color: tone,
          textDecorationLine: struck ? "line-through" : "none",
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** The size at which an amount fits in the width there is. */
export function fitted(text: string, width: number, most: number): number {
  const ems = [...text].reduce((all, letter) => all + (letter === "," || letter === "." ? 0.27 : letter === "-" ? 0.4 : 0.6), 0);
  return Math.min(most, Math.floor(width / ems));
}
