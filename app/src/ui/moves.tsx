import { type ReactNode, useEffect, useRef } from "react";
import { Animated, Easing, type StyleProp, View, type ViewStyle } from "react-native";

import { themed } from "../theme";
import { color } from "../tokens";
import { useCalm } from "./calm";

const SETTLE = Easing.bezier(0.23, 1, 0.32, 1);

/** Something dropping into place, like a face onto a dish. */
export function Land({ after = 0, style, children }: { after?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const calm = useCalm();
  const down = useRef(new Animated.Value(calm ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(down, { toValue: 1, delay: calm ? 0 : after, duration: calm ? 0 : 450, easing: SETTLE, useNativeDriver: true }).start();
  }, [after, calm, down]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: down.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: "clamp" }),
          transform: [
            { translateY: down.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) },
            { scale: down.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** A highlighter drawn behind a name. It sweeps in from the left. */
export function Marked({ on, centred, children }: { on: boolean; centred?: boolean; children: ReactNode }) {
  const calm = useCalm();
  const across = useRef(new Animated.Value(on && calm ? 1 : 0)).current;
  useEffect(() => {
    if (!on) return across.setValue(0);
    Animated.timing(across, { toValue: 1, duration: calm ? 0 : 450, easing: SETTLE, useNativeDriver: true }).start();
  }, [on, calm, across]);
  return (
    <View style={{ alignSelf: centred ? "center" : "flex-start", maxWidth: "100%" }}>
      {on && <Animated.View style={[styles.mark, { transform: [{ scaleX: across }] }]} />}
      {children}
    </View>
  );
}

/** Coming up into place, for what a screen opens with. */
export function Rise({ after = 0, style, children }: { after?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const calm = useCalm();
  const up = useRef(new Animated.Value(calm ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(up, { toValue: 1, delay: calm ? 0 : after, duration: calm ? 0 : 420, easing: SETTLE, useNativeDriver: true }).start();
  }, [after, calm, up]);
  const translateY = up.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  return <Animated.View style={[style, { opacity: up, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

const styles = themed(() => ({
  mark: {
    position: "absolute",
    left: -5,
    right: -5,
    top: "12%",
    bottom: "12%",
    backgroundColor: color.highlight,
    transformOrigin: "left",
  },
}));
