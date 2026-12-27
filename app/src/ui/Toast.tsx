import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { themed } from "../theme";
import { color } from "../tokens";
import { useCalm } from "./calm";
import { Words } from "./Words";

type Message = { text: string; undo?: () => void };
type Shown = Message & { key: number };

const ToastContext = createContext<(message: Message) => void>(() => undefined);
/** Says that something was done, with a way to take it back. It stays when the screen changes. */
export const useToast = () => useContext(ToastContext);

const STAYS = 7000;

export function Toasts({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown>();
  const show = useCallback((message: Message) => setShown((last) => ({ ...message, key: (last?.key ?? 0) + 1 })), []);
  return (
    <ToastContext value={show}>
      {children}
      {shown && <Toast key={shown.key} message={shown} onGone={() => setShown((now) => (now?.key === shown.key ? undefined : now))} />}
    </ToastContext>
  );
}

function Toast({ message, onGone }: { message: Shown; onGone: () => void }) {
  const { bottom } = useSafeAreaInsets();
  const calm = useCalm();
  const away = useRef(new Animated.Value(1)).current;
  const leave = useRef(() => undefined as void);
  leave.current = () => Animated.timing(away, { toValue: 1, duration: calm ? 0 : 180, useNativeDriver: true }).start(onGone);

  useEffect(() => {
    Animated.spring(away, { toValue: 0, speed: 18, bounciness: 4, useNativeDriver: true }).start();
    const timer = setTimeout(() => leave.current(), STAYS);
    return () => clearTimeout(timer);
  }, [away]);

  const look = {
    opacity: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }],
  };
  return (
    // Above the microphone, so it can still be reached
    <View pointerEvents="box-none" style={[styles.place, { bottom: Math.max(bottom, 12) + 146 }]}>
      <Animated.View accessibilityLiveRegion="polite" style={[styles.toast, look]}>
        <Words weight={600} tone={color.onVoice} style={styles.text}>
          {message.text}
        </Words>
        {message.undo && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              message.undo?.();
              leave.current();
            }}
            style={styles.undo}
          >
            <Words weight={700} tone={color.onVoice} style={{ textDecorationLine: "underline" }}>
              Undo
            </Words>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = themed(() => ({
  place: { position: "absolute", left: 20, right: 20, alignItems: "center" },
  toast: { flexDirection: "row", alignItems: "center", minHeight: 52, borderRadius: 26, backgroundColor: color.voice, paddingLeft: 22 },
  text: { flexShrink: 1, paddingVertical: 12, paddingRight: 22 },
  undo: { minHeight: 52, justifyContent: "center", paddingLeft: 4, paddingRight: 22 },
}));
