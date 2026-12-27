import { setStatusBarStyle } from "expo-status-bar";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Easing, StyleSheet, useWindowDimensions } from "react-native";

import { useInviteLinks } from "./invite";
import type { View as Split } from "./server";
import { themed, useTheme } from "./theme";
import { color } from "./tokens";
import { useCalm } from "./ui/calm";

export type Route =
  | { screen: "welcome" }
  | { screen: "home" }
  | { screen: "invite"; token: string }
  | { screen: "settings" }
  /** For a group, everyone in it is at the table from the start. */
  | { screen: "scan"; group?: string }
  /** `first` is the split as the last screen had it. `speak` says its reply out loud and goes on from there. */
  | { screen: "split"; id: string; first?: Split; speak?: boolean }
  | { screen: "friend"; id: string }
  | { screen: "group"; id: string }
  | { screen: "settle"; group: string };

type Placed = { key: number; route: Route };
type Stack = {
  placed: Placed[];
  leaving?: Placed;
  /** The key of the screen that has finished coming in, so the ones under it can stop being drawn. */
  settled: number;
  wake: number;
};

type Nav = {
  push: (route: Route) => void;
  /** Without a slide, for a screen that carries on from the last one. */
  replace: (route: Route) => void;
  /** Leaves nothing to go back to. */
  restart: (route: Route) => void;
  /** `wake` opens the microphone on the screen it goes back to. */
  back: (wake?: boolean) => void;
};

const NavContext = createContext<Nav>({ push: () => undefined, replace: () => undefined, restart: () => undefined, back: () => undefined });
export const useNav = () => useContext(NavContext);

const ScreenContext = createContext({ isTop: true, wake: 0 });
/** Whether this screen is the one being looked at. `wake` goes up when it should start listening. */
export const useScreen = () => useContext(ScreenContext);

let keys = 0;

/** The screens, one on top of the other. */
export function Screens({ first, children }: { first: Route; children: (route: Route) => ReactNode }) {
  const [{ placed, leaving, settled, wake }, setStack] = useState<Stack>(() => {
    const key = ++keys;
    return { placed: [{ key, route: first }], settled: key, wake: 0 };
  });

  const nav = useMemo<Nav>(
    () => ({
      push: (route) => setStack((stack) => ({ ...stack, placed: [...stack.placed, { key: ++keys, route }], leaving: undefined })),
      replace: (route) =>
        setStack((stack) => {
          const key = ++keys;
          return { ...stack, placed: [...stack.placed.slice(0, -1), { key, route }], settled: key };
        }),
      restart: (route) =>
        setStack(({ wake }) => {
          const key = ++keys;
          return { placed: [{ key, route }], settled: key, wake };
        }),
      back: (wake) =>
        setStack((stack) => {
          const left = stack.placed.slice(0, -1);
          const top = left.at(-1);
          if (!top) return stack;
          return { placed: left, leaving: stack.placed.at(-1), settled: top.key, wake: stack.wake + (wake ? 1 : 0) };
        }),
    }),
    [],
  );

  useInviteLinks(useCallback((token) => nav.push({ screen: "invite", token }), [nav]));

  const depth = useRef(placed.length);
  depth.current = placed.length;
  useEffect(() => {
    // Registered first, so anything a screen has open closes before the screen does
    const pressed = BackHandler.addEventListener("hardwareBackPress", () => {
      if (depth.current < 2) return false;
      nav.back();
      return true;
    });
    return () => pressed.remove();
  }, [nav]);

  const top = placed.at(-1)?.key;
  return (
    <NavContext value={nav}>
      {[...placed, ...(leaving ? [leaving] : [])].map(({ key, route }) => {
        const isLeaving = key === leaving?.key;
        return (
          <Layer
            key={key}
            slides={key !== settled || isLeaving}
            leaving={isLeaving}
            hidden={!isLeaving && key !== top && settled === top}
            isTop={key === top}
            wake={wake}
            onSettled={() =>
              setStack((stack) => {
                if (isLeaving) return stack.leaving?.key === key ? { ...stack, leaving: undefined } : stack;
                return stack.placed.at(-1)?.key === key ? { ...stack, settled: key } : stack;
              })
            }
          >
            {children(route)}
          </Layer>
        );
      })}
    </NavContext>
  );
}

function Layer({
  slides,
  leaving,
  hidden,
  isTop,
  wake,
  onSettled,
  children,
}: {
  slides: boolean;
  leaving: boolean;
  hidden: boolean;
  isTop: boolean;
  wake: number;
  onSettled: () => void;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const calm = useCalm();
  const away = useRef(new Animated.Value(slides ? 1 : 0)).current;
  const settle = useRef(onSettled);
  settle.current = onSettled;
  const screen = useMemo(() => ({ isTop, wake }), [isTop, wake]);

  useEffect(() => {
    const move = Animated.timing(away, {
      toValue: leaving ? 1 : 0,
      duration: calm ? 0 : leaving ? 200 : 320,
      easing: leaving ? Easing.in(Easing.quad) : Easing.bezier(0.23, 1, 0.32, 1),
      useNativeDriver: true,
    });
    move.start(({ finished }) => finished && settle.current());
    return () => move.stop();
  }, [leaving, calm, away]);

  const translateX = away.interpolate({ inputRange: [0, 1], outputRange: [0, width] });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.layer, hidden && styles.hidden, { transform: [{ translateX }] }]}
      importantForAccessibility={hidden || leaving ? "no-hide-descendants" : "auto"}
      pointerEvents={leaving ? "none" : "auto"}
    >
      <ScreenContext value={screen}>{children}</ScreenContext>
    </Animated.View>
  );
}

/** Android's back button, for whatever is open on this screen. */
export function useBack(onBack: () => void, isOpen = true) {
  const { isTop } = useScreen();
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!isOpen || !isTop) return;
    const pressed = BackHandler.addEventListener("hardwareBackPress", () => {
      latest.current();
      return true;
    });
    return () => pressed.remove();
  }, [isOpen, isTop]);
}

const statusBars: { style: "dark" | "light" }[] = [];
const applyStatusBar = () => setStatusBarStyle(statusBars.at(-1)?.style ?? "dark");

/** The clock and battery at the top have to be readable on what's behind them. The last one to ask
 * decides, so something that covers a screen can have its own until it's gone. */
export function useStatusBar(style: "dark" | "light") {
  const { isTop } = useScreen();
  const theme = useTheme();
  useEffect(() => {
    if (!isTop) return;
    const mine = { style: theme === "dark" ? ("light" as const) : style };
    statusBars.push(mine);
    applyStatusBar();
    return () => {
      statusBars.splice(statusBars.indexOf(mine), 1);
      applyStatusBar();
    };
  }, [isTop, style, theme]);
}

const styles = themed(() => ({
  layer: { backgroundColor: color.background },
  hidden: { display: "none" },
}));
