import { type ReactNode, useRef } from "react";
import { Animated, Pressable, type StyleProp, StyleSheet, type ViewStyle } from "react-native";

import { color, shadow } from "../tokens";
import { Icon } from "./Icon";
import type { IconName } from "./icons";
import { Words } from "./Words";

type PressProps = {
  label?: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  selected?: boolean;
  role?: "button" | "tab" | "switch" | "checkbox";
};

/** Anything round or yellow gives a little when it's pressed. */
export function Press({ label, onPress, disabled, style, children, selected, role = "button" }: PressProps) {
  const size = useRef(new Animated.Value(1)).current;
  const to = (value: number) => Animated.spring(size, { toValue: value, useNativeDriver: true, speed: 40, bounciness: 0 }).start();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected, checked: role === "switch" || role === "checkbox" ? selected : undefined }}
      disabled={disabled}
      // Without the press itself, which "back" would take as its own argument
      onPress={() => onPress()}
      onPressIn={() => to(0.95)}
      onPressOut={() => to(1)}
      hitSlop={6}
    >
      <Animated.View style={[style, { opacity: disabled ? 0.45 : 1, transform: [{ scale: size }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

const looks = () => ({
  paper: { back: color.sheet, tone: color.text, boxShadow: shadow.button },
  voice: { back: color.voiceRaised, tone: color.onVoice, boxShadow: undefined },
  clear: { back: "transparent", tone: color.text, boxShadow: undefined },
  clearOnBrand: { back: "transparent", tone: color.onBrand, boxShadow: undefined },
  brand: { back: color.brand, tone: color.onBrand, boxShadow: undefined },
});
const sizes = { small: [44, 22], medium: [52, 23], large: [56, 24], main: [68, 28], huge: [76, 30] } as const;

type RoundProps = {
  label: string;
  icon: IconName;
  onPress: () => void;
  look?: keyof ReturnType<typeof looks>;
  size?: keyof typeof sizes;
  disabled?: boolean;
  /** For a round button on a khata's cover. */
  back?: string;
  tone?: string;
  selected?: boolean;
};

export function RoundButton({ label, icon, onPress, look = "paper", size = "small", disabled, back, tone, selected }: RoundProps) {
  const { back: plain, tone: ink, boxShadow } = looks()[look];
  const [side, drawing] = sizes[size];
  return (
    <Press
      label={label}
      onPress={onPress}
      disabled={disabled}
      selected={selected}
      style={[styles.middle, { width: side, height: side, borderRadius: side, backgroundColor: back ?? plain, boxShadow: back ? undefined : boxShadow }]}
    >
      <Icon name={icon} size={drawing} tone={tone ?? ink} />
    </Press>
  );
}

/** Yellow, and only one on a screen. */
export function MainButton({ children, onPress, disabled, height = 56, style }: { children: string; onPress: () => void; disabled?: boolean; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Press onPress={onPress} disabled={disabled} style={[styles.middle, { minHeight: height, borderRadius: height, backgroundColor: color.brand, paddingHorizontal: 16 }, style]}>
      <Words size={height > 60 ? 21 : 19} weight={600} tone={color.onBrand} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {children}
      </Words>
    </Press>
  );
}

export function QuietButton({ children, onPress, disabled, icon, look = "raised" }: { children: string; onPress: () => void; disabled?: boolean; icon?: IconName; look?: "raised" | "sheet" | "voice" }) {
  const [back, tone] = { raised: [color.raised, color.text], sheet: [color.sheet, color.text], voice: [color.voiceRaised, color.onVoice] }[look] as [string, string];
  return (
    <Press onPress={onPress} disabled={disabled} style={[styles.middle, styles.quiet, { backgroundColor: back }]}>
      {icon && <Icon name={icon} size={18} tone={tone} />}
      <Words size={16} line={22} weight={600} tone={tone} numberOfLines={1}>
        {children}
      </Words>
    </Press>
  );
}

/** A whole line that opens something. */
export function Row({ onPress, label, style, children }: { onPress: () => void; label?: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onPress()}
      style={({ pressed }) => [styles.row, style, pressed && { backgroundColor: color.raised }]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
  quiet: { flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 22 },
  row: { flexDirection: "row", alignItems: "center" },
});
