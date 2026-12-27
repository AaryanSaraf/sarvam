import { useEffect, useState } from "react";
import { View } from "react-native";

import { color } from "../tokens";
import { Header } from "./Header";
import { Words } from "./Words";

/** Before a screen has anything to show. It says so only if that takes a while. */
export function Opening({ problem, onBack }: { problem: string; onBack: () => void }) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 600);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <Header onBack={onBack} />
      <Words size={18} tone={color.muted} accessibilityLiveRegion="polite" style={{ textAlign: "center", marginTop: 120, paddingHorizontal: 32 }}>
        {problem || (isSlow ? "Opening…" : "")}
      </Words>
    </View>
  );
}
