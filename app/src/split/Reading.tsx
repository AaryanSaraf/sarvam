import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, StyleSheet, View } from "react-native";

import { useNav, useStatusBar } from "../nav";
import { photos } from "../scan/photo";
import { Corners, Viewfinder } from "../scan/Viewfinder";
import { color } from "../tokens";
import { RoundButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { useCalm } from "../ui/calm";
import { Words } from "../ui/Words";

/** While the server reads the photo. */
export function Reading({ id, problem }: { id: string; problem: string }) {
  const nav = useNav();
  const [isSlow, setIsSlow] = useState(false);
  const photo = photos.get(id);
  useStatusBar("light");
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Viewfinder
      header={<RoundButton label="Stop and go back" icon="x" look="voice" onPress={() => nav.back()} />}
      panel={
        <View style={{ flexDirection: "row", gap: 14 }}>
          <Coin mood="thinking" />
          <View style={{ flex: 1 }}>
            <Words size={25} line={33} weight={600} tone={color.onVoice} style={{ paddingTop: 3 }}>
              Reading the bill…
            </Words>
            <Words tone={color.onVoiceMuted} accessibilityLiveRegion="polite">
              {problem || (isSlow ? "Still going. Long bills take a bit more time." : "This usually takes about 5 seconds.")}
            </Words>
          </View>
        </View>
      }
    >
      {photo && <Image source={{ uri: photo }} resizeMode="cover" accessibilityLabel="The bill you scanned" style={StyleSheet.absoluteFill} />}
      <Corners>
        <ScanLine />
      </Corners>
    </Viewfinder>
  );
}

function ScanLine() {
  const calm = useCalm();
  const [height, setHeight] = useState(0);
  const down = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (calm || !height) return;
    const ease = { duration: 2400, easing: Easing.inOut(Easing.quad), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(down, { toValue: height, ...ease }), Animated.timing(down, { toValue: 0, ...ease })]));
    loop.start();
    return () => loop.stop();
  }, [calm, height, down]);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height - 3)}>
      <Animated.View style={{ height: 3, marginHorizontal: 8, borderRadius: 2, backgroundColor: color.brand, transform: [{ translateY: down }] }} />
    </View>
  );
}
