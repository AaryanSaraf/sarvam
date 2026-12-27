import { requestRecordingPermissionsAsync, useAudioStream } from "expo-audio";
import { useRef } from "react";

import { listenAddress, Problem } from "../server";
import { forServer, loudness } from "../sound";

export type Listening = {
  /** Stops the microphone and waits for the last words. */
  finish: () => void;
  /** Stops and forgets. */
  cancel: () => void;
};

type Handlers = {
  /** Everything up to the last pause, then what's being said now. */
  words: (before: string, now: string) => void;
  /** They paused, and this is the clean version of everything so far. */
  paused: (all: string) => void;
  /** Called once, with everything that was heard. */
  end: (text: string) => void;
  problem: (message: string) => void;
  /** How loud it is, from 0 to 1. */
  level: (level: number) => void;
};

/** Only Android's settings can undo it. */
export class Blocked extends Problem {}

type Message = { part: number; text: string; final: boolean; done?: true; problem?: string };

const LONGEST_WAIT_FOR_LAST_WORDS = 6000;

/** Live voice: the microphone to our server, and words back while they're being said. */
export function useMicrophone() {
  const hear = useRef<(samples: Int16Array, rate: number) => void>(undefined);
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: "int16",
    onBuffer: ({ data, sampleRate }) => hear.current?.(new Int16Array(data), sampleRate),
  });

  /** `path` is a split's, or Home's. */
  return async function listen(path: string, on: Handlers): Promise<Listening> {
    const allowed = await requestRecordingPermissionsAsync();
    if (!allowed.granted) {
      if (allowed.canAskAgain) throw new Problem("PaiSay needs the microphone to hear you. Or type it instead.");
      throw new Blocked("The microphone is blocked for PaiSay. Allow it in your phone’s settings, or type it instead.");
    }

    const socket = new WebSocket(listenAddress(path));
    const parts = new Map<number, string>();
    // What's said before the connection opens is kept, so the first word isn't lost
    let waiting: ArrayBuffer[] = [];
    let ended = false;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const inOrder = () => [...parts.keys()].sort((a, b) => a - b).map((part) => parts.get(part) ?? "");
    const heard = () => inOrder().join(" ").trim();

    const sound = forServer((chunk) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(chunk.buffer);
      else waiting.push(chunk.buffer);
    });
    const mine = (samples: Int16Array, rate: number) => {
      on.level(Math.min(loudness(samples) * 7, 1));
      sound.add(samples, rate);
    };

    function stopMicrophone() {
      if (hear.current !== mine) return;
      hear.current = undefined;
      stream.stop();
      on.level(0);
    }
    function end(report?: () => void) {
      if (ended) return;
      ended = true;
      clearTimeout(giveUp);
      stopMicrophone();
      socket.close();
      report?.();
    }

    socket.onopen = () => {
      for (const chunk of waiting) socket.send(chunk);
      waiting = [];
      if (giveUp) socket.send("done");
    };
    socket.onmessage = ({ data }: MessageEvent<string>) => {
      const message = JSON.parse(data) as Message;
      if (message.done) end(() => on.end(heard()));
      else if (message.problem) end(() => (heard() ? on.end(heard()) : on.problem(message.problem as string)));
      else {
        parts.set(message.part, message.text);
        const said = inOrder();
        on.words(said.slice(0, -1).join(" ").trim(), said.at(-1) ?? "");
        if (message.final && heard()) on.paused(heard());
      }
    };
    // Dropped halfway: use what was heard so far
    socket.onclose = () =>
      end(() => (heard() ? on.end(heard()) : on.problem("The connection dropped. Try again, or type it instead.")));

    try {
      hear.current = mine;
      await stream.start();
    } catch {
      end();
      throw new Problem("The microphone couldn’t start. Another app may be using it.");
    }

    return {
      finish() {
        if (ended || giveUp) return;
        stopMicrophone();
        sound.finish();
        giveUp = setTimeout(() => end(() => on.end(heard())), LONGEST_WAIT_FOR_LAST_WORDS);
        if (socket.readyState === WebSocket.OPEN) socket.send("done");
      },
      cancel: () => end(),
    };
  };
}
