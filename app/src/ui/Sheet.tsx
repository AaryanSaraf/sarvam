import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Animated, Easing, Keyboard, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBack } from "../nav";
import { themed } from "../theme";
import { color } from "../tokens";
import { MainButton, RoundButton } from "./buttons";
import { useCalm } from "./calm";
import { Words } from "./Words";

/** Resolves to what went wrong, or "" once it's saved. */
export type Saving = Promise<string>;

const Finish = createContext<(saving: Saving) => void>(() => undefined);
/** For other buttons inside a sheet that save and close it. */
export const useFinish = () => useContext(Finish);

/** A form that slides up over the screen it belongs to, so it has to come last on it.
 *
 * `onSave` returns nothing when a field needs fixing. The sheet stays open until the save has worked,
 * so nothing typed is lost. Closing any other way changes nothing. */
export function Sheet({
  title,
  save = "Save",
  onSave,
  onClose,
  children,
}: {
  title: string;
  save?: string;
  /** Without it there's nothing to save, only to look at. */
  onSave?: () => Saving | undefined;
  onClose: () => void;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const { bottom, top } = useSafeAreaInsets();
  const calm = useCalm();
  const down = useRef(new Animated.Value(1)).current;
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const slide = (to: 0 | 1, then?: () => void) =>
    Animated.timing(down, {
      toValue: to,
      duration: calm ? 0 : to ? 200 : 320,
      easing: to ? Easing.in(Easing.quad) : Easing.bezier(0.32, 0.72, 0, 1),
      useNativeDriver: true,
    }).start(then);
  useEffect(() => slide(0), []);

  function close() {
    Keyboard.dismiss();
    slide(1, onClose);
  }
  useBack(close);

  async function finish(saving: Saving) {
    setBusy(true);
    const problem = await saving;
    setBusy(false);
    setProblem(problem);
    if (!problem) close();
  }
  function submit() {
    const saving = busy ? undefined : onSave?.();
    if (saving) finish(saving);
  }

  return (
    <View style={[StyleSheet.absoluteFill, styles.over]} accessibilityViewIsModal>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: color.voice, opacity: down.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }) }]}
      />
      <Pressable accessibilityLabel="Close" style={{ flex: 1, minHeight: top + 24 }} onPress={close} />
      <Animated.View
        style={[
          styles.sheet,
          { maxHeight: height * 0.9 - top },
          { transform: [{ translateY: down.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }] },
        ]}
      >
        <View style={styles.head}>
          <Words size={24} line={32} weight={700} style={styles.title} accessibilityRole="header">
            {title}
          </Words>
          <RoundButton label="Close" icon="x" look="clear" onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} style={{ flexGrow: 0, flexShrink: 1 }}>
          <Finish value={finish}>{children}</Finish>
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(bottom, 12) + 8 }}>
          {problem !== "" && (
            <Words tone={color.moneyOwed} accessibilityRole="alert" style={{ marginBottom: 12 }}>
              {problem}
            </Words>
          )}
          {onSave && (
            <MainButton onPress={submit} disabled={busy}>
              {save}
            </MainButton>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = themed(() => ({
  over: { zIndex: 10, justifyContent: "flex-end" },
  sheet: { flexShrink: 1, backgroundColor: color.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingLeft: 20, paddingRight: 10, paddingTop: 18 },
  title: { flex: 1, paddingTop: 6, letterSpacing: -0.3 },
  body: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 },
}));
