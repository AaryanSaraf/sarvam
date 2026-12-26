import { requestRecordingPermissionsAsync, useAudioStream } from "expo-audio";
import { useEffect, useRef, useState } from "react";

import { listenAddress, startSplit } from "./server";
import { forServer, loudness } from "./sound";

type Message = { part: number; text: string; done?: true; problem?: string };
export type Facts = { rate?: number; firstWords?: number; lastWords?: number };

const LONGEST_WAIT_FOR_LAST_WORDS = 6000;

/** Live voice: the phone's microphone to our server, and words back while you talk. */
export function useListening() {
  const [state, setState] = useState<"idle" | "starting" | "listening" | "finishing">("idle");
  const [words, setWords] = useState("");
  const [level, setLevel] = useState(0);
  const [problem, setProblem] = useState("");
  const [facts, setFacts] = useState<Facts>({});

  const split = useRef<string>(undefined);
  const live = useRef<{ hear: (samples: Int16Array, rate: number) => void; finish: () => void; close: () => void }>(
    undefined,
  );
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: "int16",
    onBuffer: ({ data, sampleRate }) => live.current?.hear(new Int16Array(data), sampleRate),
  });

  useEffect(() => () => live.current?.close(), []);

  async function start() {
    setState("starting");
    setWords("");
    setProblem("");
    setFacts({});
    try {
      if (!(await requestRecordingPermissionsAsync()).granted)
        throw new Error("The microphone is blocked. Allow it in Android’s settings for PaiSay.");
      split.current ??= await startSplit();
      open(split.current);
      await stream.start();
      setState("listening");
    } catch (error) {
      live.current?.close();
      setProblem(error instanceof Error ? error.message : String(error));
      setState("idle");
    }
  }

  function open(splitId: string) {
    const socket = new WebSocket(listenAddress(splitId));
    const parts = new Map<number, string>();
    const began = Date.now();
    // What's said before the connection opens is kept, so the first word isn't lost
    let waiting: ArrayBuffer[] = [];
    let finishedAt = 0;
    let ended = false;
    let giveUp: ReturnType<typeof setTimeout> | undefined;

    const sound = forServer((chunk) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(chunk.buffer);
      else waiting.push(chunk.buffer);
    });

    function close(message = "") {
      if (ended) return;
      ended = true;
      clearTimeout(giveUp);
      stream.stop();
      socket.close();
      live.current = undefined;
      setLevel(0);
      setProblem(message);
      setState("idle");
    }

    socket.onopen = () => {
      for (const chunk of waiting) socket.send(chunk);
      waiting = [];
      if (finishedAt) socket.send("done");
    };
    socket.onmessage = ({ data }: MessageEvent<string>) => {
      const message = JSON.parse(data) as Message;
      if (message.done) {
        setFacts((known) => ({ ...known, lastWords: Date.now() - finishedAt }));
        close();
      } else if (message.problem) close(message.problem);
      else {
        parts.set(message.part, message.text);
        setWords([...parts.keys()].sort((a, b) => a - b).map((part) => parts.get(part)).join(" ").trim());
        setFacts((known) => ({ ...known, firstWords: known.firstWords ?? Date.now() - began }));
      }
    };
    socket.onclose = () => close("The connection dropped.");

    live.current = {
      hear(samples, rate) {
        if (finishedAt) return;
        setLevel(loudness(samples));
        setFacts((known) => (known.rate === rate ? known : { ...known, rate }));
        sound.add(samples, rate);
      },
      finish() {
        if (finishedAt) return;
        stream.stop();
        sound.finish();
        finishedAt = Date.now();
        setLevel(0);
        setState("finishing");
        giveUp = setTimeout(close, LONGEST_WAIT_FOR_LAST_WORDS);
        if (socket.readyState === WebSocket.OPEN) socket.send("done");
      },
      close,
    };
  }

  return { state, words, level, problem, facts, start, finish: () => live.current?.finish() };
}
