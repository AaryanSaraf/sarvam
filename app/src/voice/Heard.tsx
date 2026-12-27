import { type ComponentRef, useRef } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { withNames } from "@shared/mentions";

import { color } from "../tokens";
import { Face, type Someone } from "../ui/Face";
import { Words } from "../ui/Words";

type Props = {
  /** Up to the last pause, and what's being said now. */
  before: string;
  now: string;
  /** Shown until the first word. */
  instead: string;
  /** People whose face goes before their name. */
  known: Someone[];
  big?: boolean;
};

/** What we've heard so far, in big letters. */
export function Heard({ before, now, instead, known, big }: Props) {
  const box = useRef<ComponentRef<typeof ScrollView>>(null);
  const said = `${before} ${now}`.trim();
  const [size, line] = letters(said || instead, big);
  const face = Math.round(size * 1.03);

  return (
    <ScrollView
      ref={box}
      onContentSizeChange={() => box.current?.scrollToEnd({ animated: true })}
      style={{ maxHeight: line * (big ? 6 : 4), flexGrow: 0 }}
      showsVerticalScrollIndicator={false}
    >
      <View accessible accessibilityLabel={said || instead} style={[styles.words, { columnGap: size * 0.24 }]}>
        {!said && <Text size={size} line={line} text={instead} tone={color.onBrandMuted} />}
        {[
          { text: before, tone: color.onBrandMuted },
          { text: now, tone: color.onBrand },
        ].flatMap(({ text, tone }, half) =>
          withNames(text, known.map(({ name }) => name)).flatMap(({ text, who }, i) => {
            const person = who && known.find(({ name }) => name === who);
            if (person)
              return [
                <View key={`${half}.${i}`} style={styles.friend}>
                  <Face person={person} size={face} style={{ marginRight: 6 }} />
                  <Text size={size} line={line} text={text} tone={tone} />
                </View>,
              ];
            return text
              .split(/\s+/)
              .filter(Boolean)
              .map((word, j) => <Text key={`${half}.${i}.${j}`} size={size} line={line} text={word} tone={tone} />);
          }),
        )}
      </View>
    </ScrollView>
  );
}

function Text({ size, line, text, tone }: { size: number; line: number; text: string; tone: string }) {
  return (
    <Words size={size} line={line} weight={600} tone={tone} style={styles.word}>
      {text}
    </Words>
  );
}

/** Long sentences get smaller letters, so what's above stays in view. */
export function letters(text: string, big?: boolean): [size: number, line: number] {
  if (big && text.length <= 70) return [30, 42];
  return text.length > (big ? 140 : 55) ? [20, 28] : [25, 33];
}

const styles = StyleSheet.create({
  words: { flexDirection: "row", flexWrap: "wrap" },
  friend: { flexDirection: "row", alignItems: "center", maxWidth: "100%" },
  word: { flexShrink: 1, letterSpacing: -0.2 },
});
