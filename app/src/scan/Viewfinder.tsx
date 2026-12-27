import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { themed } from "../theme";
import { color } from "../tokens";
import { Top } from "../ui/Header";

/** The dark screen a bill is photographed on, and then read on. */
export function Viewfinder({ header, children, panel }: { header: ReactNode; children: ReactNode; panel: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.voice }}>
      <View style={styles.view}>
        {children}
        <View style={styles.header}>
          <Top>{header}</Top>
        </View>
      </View>
      <View style={{ minHeight: 170, paddingTop: 18, paddingHorizontal: 28, paddingBottom: Math.max(bottom, 12) + 14 }}>{panel}</View>
    </View>
  );
}

/** Four corners around where the bill goes. */
export function Corners({ children }: { children?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[styles.corners, { top: top + 76 }]}>
      <View style={[styles.corner, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 20 }]} />
      <View style={[styles.corner, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 20 }]} />
      <View style={[styles.corner, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 20 }]} />
      <View style={[styles.corner, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 20 }]} />
      {children}
    </View>
  );
}

const styles = themed(() => ({
  view: { flex: 1, overflow: "hidden", backgroundColor: color.voiceRaised },
  header: { position: "absolute", top: 0, left: 0, right: 0 },
  corners: { position: "absolute", left: 34, right: 34, bottom: 28 },
  corner: { position: "absolute", width: 44, height: 44, borderColor: color.brand },
}));
