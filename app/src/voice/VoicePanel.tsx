import { type ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Talking } from "@shared/useTalk";

import { useBack } from "../nav";
import { themed } from "../theme";
import { color } from "../tokens";
import { MainButton, Press, QuietButton, RoundButton } from "../ui/buttons";
import { Coin, type Mood } from "../ui/Coin";
import { useCalm } from "../ui/calm";
import type { Someone } from "../ui/Face";
import { Words } from "../ui/Words";
import { Edge } from "./Edge";
import { Heard, letters } from "./Heard";
import { TypeIt } from "./TypeIt";

type Props = {
  talk: Talking;
  /** What PaiSay said last, or would ask now. Empty when there's nothing to say yet. */
  text: string;
  /** Smaller, under that. */
  aside?: ReactNode;
  /** An example of what to say, for when there's nothing else on the panel. */
  hint?: string;
  /** What to do about what PaiSay said, like saving it. */
  action?: { label: string; onPress: () => void; busy?: boolean };
  known: Someone[];
  /** What goes next to the microphone. Otherwise it's whether replies are spoken. */
  left?: ReactNode;
  /** An example inside the box for typing. */
  example: string;
  /** Bigger letters, for a screen with nothing else to look at while they talk. */
  big?: boolean;
};

/** Whose turn it is: a flat line when nobody's talking, yellow when they are, black when PaiSay is. */
export function VoicePanel(props: Props) {
  const { talk, action } = props;
  const { phase, asked, words } = talk;
  const [typing, setTyping] = useState(false);
  const isOpen = phase === "starting" || phase === "listening" || phase === "finishing";
  // The question and its button stay until the first word, so there's still something to tap
  const isWaiting = isOpen && !!asked?.offers && !!action && !words.now && phase !== "finishing";
  useBack(talk.cancel, phase !== "idle" && phase !== "thinking");

  function send(text: string) {
    setTyping(false);
    talk.submit(text);
  }

  function type() {
    talk.cancel();
    setTyping(true);
  }

  if (isOpen && !isWaiting) return <You {...props} />;
  if (isWaiting || phase === "thinking" || phase === "speaking" || (action && !typing && !talk.problem))
    return <PaiSay {...props} isWaiting={isWaiting} onType={type} />;
  return <Quiet {...props} typing={typing} setTyping={setTyping} send={send} />;
}

function Panel({ back, top = 2, children }: { back: string; top?: number; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return <View style={{ backgroundColor: back, paddingTop: top, paddingHorizontal: 24, paddingBottom: Math.max(bottom, 12) + 14 }}>{children}</View>;
}

function You({ talk, known, big }: Props) {
  const { phase, asked, words } = talk;
  const instead = asked?.text || (phase === "starting" ? "Opening the microphone…" : "I’m listening…");
  return (
    <Panel back={color.brand}>
      <Edge level={talk.level} whose="you" moving={phase === "listening"} />
      <Heard before={words.before} now={words.now} instead={instead} known={known} big={big} />
      <View style={[styles.row, { gap: 16, marginTop: 18 }]}>
        <Press
          label="Done talking"
          onPress={talk.finish}
          disabled={phase !== "listening"}
          style={[styles.round, { width: 68, height: 68, backgroundColor: color.voice }]}
        >
          <View style={{ width: 24, height: 24, borderRadius: 6, backgroundColor: color.brand }} />
        </Press>
        <Words size={16} line={22} tone={color.onBrandMuted} style={styles.grow} accessibilityLiveRegion="polite">
          {phase === "finishing" ? "Getting the last words…" : "Stops when you pause"}
        </Words>
        <RoundButton label="Cancel" icon="x" look="clearOnBrand" size="medium" onPress={talk.cancel} />
      </View>
    </Panel>
  );
}

function PaiSay({ talk, text, action, isWaiting, onType }: Props & { isWaiting: boolean; onType: () => void }) {
  const { phase } = talk;
  const isThinking = phase === "thinking";
  return (
    <Panel back={color.voice}>
      <Edge level={talk.level} whose="paisay" moving={phase === "speaking"} />
      <Line mood={isThinking ? "thinking" : phase === "speaking" ? "talking" : "quiet"} text={isThinking ? "Working it out…" : text} tone={color.onVoice}>
        {isThinking && talk.words.now !== "" && (
          <Words tone={color.onVoiceMuted} numberOfLines={2} style={{ marginTop: 4 }}>{`“${talk.words.now}”`}</Words>
        )}
      </Line>
      <View style={[styles.row, { gap: 12, marginTop: 20 }]}>
        {action && !isThinking ? (
          <>
            <View style={styles.grow}>
              <MainButton height={68} onPress={action.onPress} disabled={action.busy}>
                {action.label}
              </MainButton>
            </View>
            <RoundButton label="Type instead" icon="keyboard" look="voice" size="medium" onPress={onType} />
            {isWaiting ? (
              <Pulsing>
                <RoundButton label="Stop listening" icon="mic" look="brand" size="main" onPress={talk.cancel} />
              </Pulsing>
            ) : (
              <RoundButton label="Say yes, or what to fix" icon="mic" look="voice" size="main" onPress={talk.start} />
            )}
          </>
        ) : (
          <>
            <RoundButton label="Talk" icon="mic" look="brand" size="main" disabled={isThinking} onPress={talk.start} />
            <Words size={16} line={22} tone={color.onVoiceMuted} style={styles.grow}>
              {phase === "speaking" ? "Just answer. The mic opens when I finish." : ""}
            </Words>
            <Mute talk={talk} look="voice" />
          </>
        )}
      </View>
    </Panel>
  );
}

function Quiet({
  talk,
  text,
  aside,
  hint,
  left,
  example,
  typing,
  setTyping,
  send,
}: Props & { typing: boolean; setTyping: (typing: boolean) => void; send: (text: string) => void }) {
  const { width } = useWindowDimensions();
  const { problem, unsent } = talk;
  return (
    <Panel back={color.background} top={16}>
      {problem || text ? (
        <Line mood="quiet" text={problem || text} isAlert={!!problem}>
          {problem && unsent && !typing ? (
            <View style={[styles.row, styles.below]}>
              <QuietButton onPress={() => talk.submit(unsent)}>Send it again</QuietButton>
            </View>
          ) : talk.isBlocked ? (
            <View style={[styles.row, styles.below]}>
              <QuietButton onPress={() => Linking.openSettings()}>Open settings</QuietButton>
            </View>
          ) : (
            !problem && aside
          )}
        </Line>
      ) : (
        hint && !typing && <Words tone={color.muted} style={{ textAlign: "center" }}>{hint}</Words>
      )}
      {typing ? (
        <TypeIt start={unsent} example={example} onSend={send} onClose={() => setTyping(false)} />
      ) : (
        <View style={[styles.dock, { gap: Math.min(36, width * 0.09) }]}>
          <View style={styles.flat} />
          {left ?? <Mute talk={talk} look="paper" />}
          <RoundButton label="Talk" icon="mic" look="brand" size="huge" onPress={talk.start} />
          <RoundButton label="Type instead" icon="keyboard" size="large" onPress={() => setTyping(true)} />
        </View>
      )}
    </Panel>
  );
}

/** PaiSay's words, next to its face. */
function Line({ mood, text, tone, isAlert, children }: { mood: Mood; text: string; tone?: string; isAlert?: boolean; children?: ReactNode }) {
  const { height } = useWindowDimensions();
  const [size, line] = letters(text);
  return (
    <View style={[styles.row, { alignItems: "flex-start", gap: 14 }]}>
      <Coin mood={mood} />
      <View style={styles.grow}>
        <ScrollView style={{ maxHeight: Math.min(168, height * 0.27), flexGrow: 0 }} showsVerticalScrollIndicator={false}>
          <Words
            size={size}
            line={line}
            weight={600}
            tone={tone}
            accessibilityRole={isAlert ? "alert" : undefined}
            accessibilityLiveRegion="polite"
            style={{ paddingTop: size > 20 ? 3 : 7, letterSpacing: -0.2 }}
          >
            {text}
          </Words>
        </ScrollView>
        {children}
      </View>
    </View>
  );
}

function Mute({ talk, look }: { talk: Talking; look: "paper" | "voice" }) {
  return (
    <RoundButton
      label={talk.muted ? "Replies are only shown. Read them aloud" : "Replies are read aloud. Only show them"}
      icon={talk.muted ? "volume-x" : "volume-2"}
      look={look}
      size={look === "paper" ? "large" : "medium"}
      onPress={talk.toggleMuted}
    />
  );
}

/** A ring that keeps going out from the microphone while it's open. */
function Pulsing({ children }: { children: ReactNode }) {
  const out = useRef(new Animated.Value(0)).current;
  const calm = useCalm();
  useEffect(() => {
    if (calm) return;
    const loop = Animated.loop(Animated.timing(out, { toValue: 1, duration: 1400, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [calm, out]);
  const ring = {
    opacity: out.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
    transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
  };
  return (
    <View>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 34, backgroundColor: color.brand }, ring]} />
      {children}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1 },
  below: { marginTop: 12 },
  round: { borderRadius: 999, alignItems: "center", justifyContent: "center" },
  dock: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginHorizontal: -24, marginTop: 16 },
  flat: { position: "absolute", left: 0, right: 0, top: "50%", height: 2, marginTop: -1, backgroundColor: color.text },
}));
