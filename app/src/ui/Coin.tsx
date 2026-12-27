import { useEffect, useRef } from "react";
import { Animated } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";

import { color } from "../tokens";
import { useCalm } from "./calm";

export type Mood = "quiet" | "talking" | "thinking";

/** The coin from our logo. With a mood it's PaiSay itself, and the voice line is its mouth. */
export function Coin({ mood, size = 40 }: { mood?: Mood; size?: number }) {
  const turn = useRef(new Animated.Value(0)).current;
  const calm = useCalm();
  const moves = !calm && (mood === "thinking" || mood === "talking");
  useEffect(() => {
    if (!moves) return;
    const time = mood === "talking" ? 260 : 700;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(turn, { toValue: 1, duration: time, useNativeDriver: true }),
        Animated.timing(turn, { toValue: -1, duration: time * 2, useNativeDriver: true }),
        Animated.timing(turn, { toValue: 0, duration: time, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      turn.setValue(0);
    };
  }, [moves, mood, turn]);

  const tilt = turn.interpolate({ inputRange: [-1, 1], outputRange: mood === "talking" ? ["-4deg", "4deg"] : ["-12deg", "12deg"] });
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate: tilt }] }}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Circle cx={16} cy={16} r={16} fill={color.brand} />
        {mood ? (
          <>
            <G fill={color.onBrand}>
              <Circle cx={11.5} cy={12} r={1.7} />
              <Circle cx={20.5} cy={12} r={1.7} />
            </G>
            <Path d="M6 20h4l2-4 3 8.5 2.8-6.5 1.7 2H26" fill="none" stroke={color.onBrand} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : (
          <Path d="M0 16h7l3-7 5 15 4-11 2.5 3H32" fill="none" stroke={color.onBrand} strokeWidth={2.25} strokeLinejoin="round" />
        )}
      </Svg>
    </Animated.View>
  );
}
