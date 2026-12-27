import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { inWords } from "../server";
import { changeSettings, useSettings } from "../settings";
import { speak } from "./speak";
import { Blocked, type Listening, useMicrophone } from "./useMicrophone";

/** starting: waiting for the microphone. finishing: waiting for the last words. */
export type Phase = "idle" | "starting" | "listening" | "finishing" | "thinking" | "speaking";

/** What to say back. `offers` when it only needs a yes, and there's a button for that as well. */
export type Reply = { text: string; asks: boolean; offers: boolean };

type Conversation<Answer> = {
  /** Sends what they said. Resolves to the answer, or to what went wrong. */
  say: (text: string) => Promise<{ answer?: Answer; problem: string }>;
  /** What the answer says, or nothing when another screen goes on with it. `spoken` when they said it. */
  reply: (answer: Answer, spoken: boolean) => Reply | undefined | void;
  /** They paused while talking, and this is everything so far. */
  paused?: (all: string) => void;
};

const QUIET_AFTER_WORDS = 3000;
const QUIET_FROM_THE_START = 12_000;
const QUIET_AFTER_AN_OFFER = 7000;
const NOTHING = { before: "", now: "" };

/** The conversation: listen, send what was said, speak the answer, and listen again if it was a question. */
export function useTalk<Answer>(path: string, { say, reply, paused }: Conversation<Answer>) {
  const listen = useMicrophone();
  const { muted } = useSettings();
  const [phase, setPhase] = useState<Phase>("idle");
  const [words, setWords] = useState(NOTHING);
  const [problem, setProblem] = useState("");
  const [isBlocked, setIsBlocked] = useState(false);
  const [unsent, setUnsent] = useState("");
  /** The question the microphone opened by itself for. */
  const [asked, setAsked] = useState<Reply>();

  /** How loud it is now, theirs or ours. For the wave, which reads it on every frame. */
  const level = useRef(0);
  const listening = useRef<Listening>(undefined);
  const speaking = useRef<() => void>(undefined);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Goes up with everything the person does, so whatever was still under way knows to stop
  const turn = useRef(0);

  function reset(): number {
    clearTimeout(quiet.current);
    listening.current?.cancel();
    listening.current = undefined;
    speaking.current?.();
    speaking.current = undefined;
    level.current = 0;
    setProblem("");
    setIsBlocked(false);
    return ++turn.current;
  }

  function fail(message: string) {
    clearTimeout(quiet.current);
    listening.current = undefined;
    level.current = 0;
    setProblem(message);
    setPhase("idle");
  }

  /** `question` when it's opening by itself after one, so silence isn't a problem to report. */
  async function start(question?: Reply) {
    const mine = reset();
    setWords(NOTHING);
    setUnsent("");
    setAsked(question);
    setPhase("starting");
    const isCurrent = () => mine === turn.current;
    try {
      const opened = await listen(path, {
        words(before, now) {
          if (!isCurrent()) return;
          setWords({ before, now });
          finishWhenQuiet(QUIET_AFTER_WORDS);
        },
        paused: (all) => isCurrent() && paused?.(all),
        end(text) {
          if (!isCurrent()) return;
          if (text) submit(text, true);
          else fail(question ? "" : "I didn’t catch anything. Try again, a little closer to the phone.");
        },
        problem: (message) => isCurrent() && fail(question ? "" : message),
        level(now) {
          if (isCurrent()) level.current = now;
        },
      });
      if (!isCurrent()) return opened.cancel();
      listening.current = opened;
      setPhase("listening");
      finishWhenQuiet(question?.offers ? QUIET_AFTER_AN_OFFER : QUIET_FROM_THE_START);
    } catch (error) {
      if (!isCurrent()) return;
      fail(inWords(error));
      setIsBlocked(error instanceof Blocked);
    }
  }

  function finishWhenQuiet(after: number) {
    clearTimeout(quiet.current);
    quiet.current = setTimeout(finish, after);
  }

  function finish() {
    clearTimeout(quiet.current);
    if (!listening.current) return;
    listening.current.finish();
    setPhase("finishing");
  }

  async function submit(text: string, spoken = false) {
    const mine = reset();
    setWords({ before: "", now: text });
    setAsked(undefined);
    setPhase("thinking");
    const { answer, problem } = await say(text);
    if (mine !== turn.current) return;
    if (!answer) {
      setUnsent(text);
      setProblem(problem);
      setPhase("idle");
      return;
    }
    setUnsent("");
    const said = reply(answer, spoken);
    if (spoken && said) sayAloud(said);
    else setPhase("idle");
  }

  /** Says the reply, and listens for the answer to it. */
  function sayAloud(said: Reply) {
    const mine = reset();
    if (muted || !said.text) {
      setPhase("idle");
      return;
    }
    setPhase("speaking");
    speaking.current = speak(path, {
      level(now) {
        level.current = now;
      },
      end(spoken) {
        if (mine !== turn.current) return;
        speaking.current = undefined;
        if (spoken && said.asks) start(said);
        else setPhase("idle");
      },
    });
  }

  function cancel() {
    reset();
    setAsked(undefined);
    setPhase("idle");
  }

  function toggleMuted() {
    if (phase === "speaking") cancel();
    changeSettings({ muted: !muted });
  }

  const isBusy = phase !== "idle";
  useEffect(() => {
    if (!isBusy) return;
    activateKeepAwakeAsync("talk").catch(() => undefined);
    return () => {
      deactivateKeepAwake("talk").catch(() => undefined);
    };
  }, [isBusy]);

  const latest = useRef({ finish, reset, cancel, phase });
  latest.current = { finish, reset, cancel, phase };
  useEffect(() => {
    // Android stops the microphone when another app opens, and nobody expects to be talked to from there
    const watching = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      if (latest.current.phase === "listening") latest.current.finish();
      else if (latest.current.phase !== "thinking") latest.current.cancel();
    });
    return () => {
      watching.remove();
      latest.current.reset();
    };
  }, []);

  return {
    phase,
    words,
    problem,
    /** The microphone can only be allowed in Android's settings now. */
    isBlocked,
    unsent,
    asked,
    level,
    muted,
    start: () => start(),
    finish,
    cancel,
    submit: (text: string) => submit(text),
    sayAloud,
    toggleMuted,
  };
}

export type Talking = ReturnType<typeof useTalk>;
