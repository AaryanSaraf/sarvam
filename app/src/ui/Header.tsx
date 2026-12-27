import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RoundButton } from "./buttons";
import type { IconName } from "./icons";
import { Words } from "./Words";

/** A way out, what this is, and at most a couple of things on the right. */
export function Header({ icon = "chevron-left", label = "Back", onBack, title, children }: { icon?: IconName; label?: string; onBack: () => void; title?: string; children?: ReactNode }) {
  const [size, lines] = fits(title ?? "");
  return (
    <Top>
      <RoundButton label={label} icon={icon} onPress={onBack} />
      <Words size={size} line={Math.round(size * 1.25)} weight={700} numberOfLines={lines} accessibilityRole="header" style={{ flex: 1, paddingTop: 2, letterSpacing: -0.2 }}>
        {title ?? ""}
      </Words>
      {children}
    </Top>
  );
}

/** Names of places can be long, and there may be an amount next to them. */
const fits = ({ length }: string) => (length <= 12 ? [21, 1] : length <= 16 ? [19, 1] : [17, 2]) as [number, number];

/** The row at the top of a screen, clear of the clock. */
export function Top({ children, sides = 16 }: { children: ReactNode; sides?: number }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, marginTop: top + 10, marginBottom: 12, paddingHorizontal: sides }}>
      {children}
    </View>
  );
}
