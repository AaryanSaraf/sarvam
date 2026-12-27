import { type ReactNode, useEffect, useRef, useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";

import { attempt, ledgerChanged } from "../ledger";
import { useBack, useNav, useScreen } from "../nav";
import { confirmHome, dropHome, getHome, type HomeReply, inWords, makeLink, type Me, Problem, sayHome, undoHome } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { RoundButton } from "../ui/buttons";
import type { Someone } from "../ui/Face";
import { useToast } from "../ui/Toast";
import { type Reply, useTalk } from "../voice/useTalk";
import { VoicePanel } from "../voice/VoicePanel";
import { Card, hasCard } from "./Card";
import { YouSheet } from "../account/YouSheet";

type Props = {
  /** The group on screen, which is what they mean unless they say otherwise. */
  group?: string;
  known: Someone[];
  hint: string;
  /** An example inside the box for typing. */
  example: string;
  /** Gets the way to send someone a payment link. */
  children: (remind: (friend: string, group?: string) => Promise<void>) => ReactNode;
  /** A form over all of it. */
  sheet?: ReactNode;
};

/** A screen with Home's microphone under it. What it brings back covers the screen until it's dealt with. */
export function HomeTalk({ group, known, hint, example, children, sheet }: Props) {
  const nav = useNav();
  const toast = useToast();
  const { isTop, wake } = useScreen();
  const [last, setLast] = useState<HomeReply>();
  const [busy, setBusy] = useState(false);
  /** Who to send a link to, once we know where they should pay. */
  const [waiting, setWaiting] = useState<{ me: Me; friend: string; group?: string }>();

  async function remind(friend: string, where?: string) {
    try {
      const { message } = await makeLink(friend, where);
      await Share.share({ message });
    } catch (error) {
      const me = error instanceof Problem && error.status === 409 ? (await getHome().catch(() => undefined))?.me : undefined;
      if (me && !(me.name && me.upi_id)) setWaiting({ me, friend, group: where });
      else toast({ text: inWords(error) });
    }
  }

  /** Goes on with what came back. Returns what to say about it, or nothing when another screen does. */
  function take(answer: HomeReply, spoken: boolean): Reply | undefined {
    if (answer.kind === "split" && answer.split) {
      setLast(undefined);
      nav.push({ screen: "split", id: answer.split.id, first: answer.split, speak: spoken });
      return undefined;
    }
    setLast(answer);
    if (answer.kind === "saved") {
      ledgerChanged();
      toast({
        text: "Saved",
        async undo() {
          const problem = await attempt(undoHome);
          ledgerChanged();
          toast({ text: problem || "That’s undone" });
        },
      });
    }
    if (answer.kind === "undone") {
      ledgerChanged();
      toast({ text: "That’s undone" });
    }
    if (answer.kind === "remind" && answer.remind) {
      setLast(undefined);
      remind(answer.remind.friend, answer.remind.group ?? undefined);
      return undefined;
    }
    return { text: answer.reply, asks: answer.asks, offers: answer.asks && hasCard(answer) };
  }

  const talk = useTalk<HomeReply>("/home", {
    async say(text) {
      try {
        return { answer: await sayHome(text, group), problem: "" };
      } catch (error) {
        return { problem: inWords(error) };
      }
    },
    reply: take,
  });
  const { phase, start, cancel } = talk;

  // "No bill, just say it", tapped on the camera
  const woken = useRef(wake);
  useEffect(() => {
    if (wake === woken.current) return;
    woken.current = wake;
    if (isTop) start();
  });
  // Whatever they tapped, the microphone doesn't stay open behind it
  useEffect(() => {
    if (!isTop) cancel();
  }, [isTop]);
  const isOver = phase === "idle" && !!last && ["saved", "undone", "dropped"].includes(last.kind);
  useEffect(() => {
    if (isOver) setLast(undefined);
  }, [isOver]);

  function close() {
    cancel();
    setLast(undefined);
    dropHome().catch(() => undefined);
  }
  const card = last && hasCard(last) ? last : undefined;
  useBack(close, !!card);

  async function agree() {
    const answer = card?.answer;
    if (answer?.friend) {
      const { friend, group: where } = answer;
      close();
      return remind(friend.id, where?.id);
    }
    setBusy(true);
    try {
      const saved = await confirmHome();
      cancel();
      take(saved, false);
    } catch (error) {
      toast({ text: inWords(error) });
    }
    setBusy(false);
  }

  const isListening = phase === "starting" || phase === "listening" || phase === "finishing";
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {card ? <Card reply={card} known={known} onClose={close} /> : children(remind)}
        {isListening && !card && <Pressable accessibilityLabel="Stop listening" onPress={cancel} style={styles.dim} />}
      </View>
      <VoicePanel
        talk={talk}
        text={last?.reply ?? ""}
        hint={hint}
        example={example}
        known={known}
        big={!card}
        left={<RoundButton label="Scan a bill" icon="scan-line" size="large" onPress={() => nav.push({ screen: "scan", group })} />}
        action={card?.asks ? { label: agreeing(card), onPress: agree, busy } : undefined}
      />
      {sheet}
      {waiting && (
        <YouSheet
          me={waiting.me}
          why="Add these first, so your friend knows who to pay and where."
          onSaved={() => remind(waiting.friend, waiting.group)}
          onClose={() => setWaiting(undefined)}
        />
      )}
    </View>
  );
}

function agreeing({ kind, answer }: HomeReply): string {
  if (kind === "answer") return `Remind ${answer?.friend?.name ?? "them"}`;
  return kind === "group" ? "Make the group" : "Save";
}

const styles = themed(() => ({
  dim: { ...StyleSheet.absoluteFill, backgroundColor: color.scrim },
}));
