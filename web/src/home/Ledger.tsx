import { ScanLine } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { agreeing, hasCard } from "@shared/edits";
import { ledgerChanged } from "@shared/ledger";
import { attempt, confirmHome, dropHome, type HomeReply, inWords, makeLink, Problem, sayHome, undoHome } from "@shared/server";
import type { Reply } from "@shared/useTalk";

import { YouSheet } from "../account/YouSheet";
import { useHome } from "../ledger";
import { RoundLink } from "../ui/buttons";
import { useNotices } from "../ui/notices";
import { useGo, useThen } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { useTalk } from "../voice/useTalk";
import { VoicePanel } from "../voice/VoicePanel";
import { type About, LedgerContext, type LedgerTools } from "./about";
import { Card } from "./Card";
import { Rail } from "./Rail";

/** Everything about who owes whom: the page, the list of people and groups on a wide screen, and the
 * microphone. What that brings back covers the page until it's dealt with. */
export function Ledger({ children }: { children: ReactNode }) {
  const go = useGo();
  const [path] = useLocation();
  const { me } = useHome();
  const { toast, share } = useNotices();
  const { listen } = useThen();
  const isWide = useIsWide();
  const [about, tell] = useState<About>({ known: [], examples: [], example: "" });
  const [last, setLast] = useState<HomeReply>();
  const [busy, setBusy] = useState(false);
  /** Who to send a link to, once we know where they should pay. */
  const [waiting, setWaiting] = useState<{ friend: string; group?: string }>();

  const remind = (friend: string, group?: string) =>
    share(async () => {
      try {
        return (await makeLink(friend, group)).message;
      } catch (error) {
        if (!(error instanceof Problem && error.status === 409 && !(me.name && me.upi_id))) throw error;
        setWaiting({ friend, group });
        return undefined;
      }
    });

  /** Goes on with what came back. Returns what to say about it, or nothing when another page does. */
  function take(answer: HomeReply, spoken: boolean): Reply | undefined {
    if (answer.kind === "split" && answer.split) {
      go(`/split/${answer.split.id}`, { speak: spoken });
      return undefined;
    }
    if (answer.kind === "remind" && answer.remind) {
      setLast(undefined);
      remind(answer.remind.friend, answer.remind.group ?? undefined);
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
    return { text: answer.reply, asks: answer.asks, offers: answer.asks && hasCard(answer) };
  }

  const talk = useTalk<HomeReply>("/home", {
    async say(text) {
      try {
        return { answer: await sayHome(text, about.group), problem: "" };
      } catch (error) {
        return { problem: inWords(error) };
      }
    },
    reply: take,
  });
  const { phase, start, cancel } = talk;
  const card = last && hasCard(last) ? last : undefined;

  // "No bill, just say it", tapped on the camera
  const hasStarted = useRef(false);
  useEffect(() => {
    if (!listen || hasStarted.current) return;
    hasStarted.current = true;
    start();
  });
  const isOver = phase === "idle" && !!last && ["saved", "undone", "dropped"].includes(last.kind);
  useEffect(() => {
    if (isOver) setLast(undefined);
  }, [isOver]);

  function close() {
    cancel();
    setLast(undefined);
    dropHome().catch(() => undefined);
  }
  // Another page is about something else, so the microphone and the card don't come along
  const leave = useRef(() => undefined as void);
  leave.current = () => {
    if (last) close();
    else if (phase !== "idle") cancel();
  };
  const wasAt = useRef(path);
  useEffect(() => {
    if (wasAt.current !== path) leave.current();
    wasAt.current = path;
  }, [path]);

  async function agree() {
    const answer = card?.answer;
    if (answer?.friend) {
      const { friend, group } = answer;
      close();
      return remind(friend.id, group?.id);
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

  const latest = useRef(remind);
  latest.current = remind;
  const ledger = useMemo<LedgerTools>(() => ({ tell, remind: (...who) => latest.current(...who) }), []);
  const isListening = phase === "starting" || phase === "listening" || phase === "finishing";
  return (
    <LedgerContext value={ledger}>
      {isWide && <Rail />}
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {card && <Card reply={card} known={about.known} onClose={close} />}
        <div className={card ? "hidden" : "contents"}>{children}</div>
        {isListening && !card && !isWide && <button type="button" aria-label="Stop listening" onClick={cancel} className="absolute inset-0 bg-scrim" />}
      </main>
      {(!about.isQuiet || card) && (
        <VoicePanel
          talk={talk}
          text={last?.reply ?? ""}
          examples={about.examples}
          example={about.example}
          known={about.known}
          big={!card}
          left={(look) => <RoundLink label="Scan a bill" icon={ScanLine} look={look} size="large" to={about.group ? `/scan?group=${about.group}` : "/scan"} />}
          action={card?.asks ? { label: agreeing(card), onClick: agree, busy } : undefined}
        />
      )}
      {waiting && (
        <YouSheet
          why="Add these first, so your friend knows who to pay and where."
          onSaved={() => remind(waiting.friend, waiting.group)}
          onClose={() => setWaiting(undefined)}
        />
      )}
    </LedgerContext>
  );
}
