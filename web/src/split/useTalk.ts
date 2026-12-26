import { useEffect, useRef, useState } from "react";
import { getReply, inWords, type View } from "./api";
import { type Listening, listen } from "./microphone";

/** starting: waiting for the microphone. finishing: waiting for the last words. */
export type Phase = "idle" | "starting" | "listening" | "finishing" | "thinking" | "speaking";

const QUIET_AFTER_WORDS = 3000;
const QUIET_FROM_THE_START = 12_000;
const NOTHING = { before: "", now: "" };
const mutedKey = "paisay-replies-muted";

/** The conversation: listen, send what was said, speak the answer, and listen again if it was a question. */
export function useTalk(splitId: string, say: (text: string) => Promise<View | undefined>) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [words, setWords] = useState(NOTHING);
  const [problem, setProblem] = useState("");
  const [unsent, setUnsent] = useState("");
  const [sound, setSound] = useState<AnalyserNode>();
  const [muted, setMuted] = useState(() => stored());
  // Whether the last answer was only shown
  const [isSilent, setIsSilent] = useState(false);

  const audio = useRef<AudioContext>(undefined);
  const listening = useRef<Listening>(undefined);
  const speaking = useRef<AudioBufferSourceNode>(undefined);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Goes up with everything the person does, so whatever was still under way knows to stop
  const turn = useRef(0);

  function reset(): number {
    clearTimeout(quiet.current);
    listening.current?.cancel();
    listening.current = undefined;
    if (speaking.current) speaking.current.onended = null;
    speaking.current?.stop();
    speaking.current = undefined;
    setSound(undefined);
    setProblem("");
    return ++turn.current;
  }

  function fail(message: string) {
    clearTimeout(quiet.current);
    listening.current = undefined;
    setSound(undefined);
    setProblem(message);
    setPhase("idle");
  }

  /** `asked` when it's opening by itself after a question, so silence isn't a problem to report. */
  async function start(asked = false) {
    const mine = reset();
    setWords(NOTHING);
    setUnsent("");
    setPhase("starting");
    const isCurrent = () => mine === turn.current;
    try {
      audio.current ??= new AudioContext();
      // Has to begin inside the tap, or phones won't play the reply later
      await audio.current.resume();
      const opened = await listen(splitId, audio.current, {
        words(before, now) {
          if (!isCurrent()) return;
          setWords({ before, now });
          finishWhenQuiet(QUIET_AFTER_WORDS);
        },
        end(text) {
          if (!isCurrent()) return;
          if (text) submit(text, true);
          else fail(asked ? "" : "I didn’t catch anything. Try again, a little closer to the phone.");
        },
        problem: (message) => isCurrent() && fail(message),
      });
      if (!isCurrent()) return opened.cancel();
      listening.current = opened;
      setSound(opened.sound);
      setPhase("listening");
      finishWhenQuiet(QUIET_FROM_THE_START);
    } catch (error) {
      if (isCurrent()) fail(inWords(error));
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
    setSound(undefined);
    setPhase("finishing");
  }

  async function submit(text: string, spoken = false) {
    const mine = reset();
    setWords({ before: "", now: text });
    setPhase("thinking");
    const view = await say(text);
    if (mine !== turn.current) return;
    if (!view) {
      setUnsent(text);
      setPhase("idle");
      return;
    }
    setUnsent("");
    setIsSilent(!spoken || muted);
    if (!spoken || muted || !view.talk.reply) {
      setPhase("idle");
      return;
    }
    await speak(mine, view.talk.topic !== "done");
  }

  async function speak(mine: number, thenListen: boolean) {
    setPhase("speaking");
    try {
      const context = audio.current;
      if (!context) throw new Error("Nothing to play it with");
      const reply = await context.decodeAudioData(await getReply(splitId));
      if (mine !== turn.current) return;
      const player = context.createBufferSource();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      player.buffer = reply;
      player.connect(analyser).connect(context.destination);
      player.onended = () => {
        if (mine !== turn.current) return;
        if (thenListen) start(true);
        else {
          setSound(undefined);
          setPhase("idle");
        }
      };
      speaking.current = player;
      setSound(analyser);
      player.start();
    } catch {
      // The reply is on screen anyway
      if (mine === turn.current) setPhase("idle");
    }
  }

  function cancel() {
    reset();
    setPhase("idle");
  }

  function toggleMuted() {
    if (phase === "speaking") cancel();
    setMuted(!muted);
    try {
      localStorage.setItem(mutedKey, String(!muted));
    } catch {
      // Still applies for this visit
    }
  }

  const latest = useRef({ finish, reset });
  latest.current = { finish, reset };
  useEffect(() => {
    // Phones stop the microphone when the screen locks or another app opens
    const onHide = () => document.hidden && latest.current.finish();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      latest.current.reset();
      audio.current?.close();
      audio.current = undefined;
    };
  }, []);

  return { phase, words, problem, unsent, sound, muted, isSilent, start: () => start(), finish, cancel, submit, toggleMuted };
}

export type Talking = ReturnType<typeof useTalk>;

function stored(): boolean {
  try {
    return localStorage.getItem(mutedKey) === "true";
  } catch {
    return false;
  }
}
