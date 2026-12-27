import { listenAddress, Problem } from "./server.ts";

export type Listening = {
  /** Stops the microphone and waits for the last words. */
  finish: () => void;
  /** Stops and forgets. */
  cancel: () => void;
};

export type Hearing = {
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

/** The microphone is off for PaiSay, and only the settings of the phone or browser can undo it. */
export class Blocked extends Problem {}

type Message = { part: number; text: string; final: boolean; done?: true; problem?: string };

const LONGEST_WAIT_FOR_LAST_WORDS = 6000;

/** Sound to our server, and words back while they're being said. `path` is a split's, or Home's.
 *
 * `stopMicrophone` may still send the last bit of sound. */
export function connect(path: string, on: Hearing, stopMicrophone: () => void): Listening & { send: (sound: ArrayBuffer) => void } {
  const socket = new WebSocket(listenAddress(path));
  const parts = new Map<number, string>();
  // What's said before the connection opens is kept, so the first word isn't lost
  let waiting: ArrayBuffer[] = [];
  let ended = false;
  let giveUp: ReturnType<typeof setTimeout> | undefined;
  const inOrder = () => [...parts.keys()].sort((a, b) => a - b).map((part) => parts.get(part) ?? "");
  const heard = () => inOrder().join(" ").trim();

  function send(sound: ArrayBuffer) {
    if (ended) return;
    if (socket.readyState === WebSocket.OPEN) socket.send(sound);
    else waiting.push(sound);
  }
  function end(report?: () => void) {
    if (ended) return;
    ended = true;
    clearTimeout(giveUp);
    if (!giveUp) stopMicrophone();
    socket.close();
    report?.();
  }

  socket.onopen = () => {
    for (const sound of waiting) socket.send(sound);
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
  socket.onclose = () => end(() => (heard() ? on.end(heard()) : on.problem("The connection dropped. Try again, or type it instead.")));

  return {
    send,
    finish() {
      if (ended || giveUp) return;
      stopMicrophone();
      giveUp = setTimeout(() => end(() => on.end(heard())), LONGEST_WAIT_FOR_LAST_WORDS);
      if (socket.readyState === WebSocket.OPEN) socket.send("done");
    },
    cancel: () => end(),
  };
}
