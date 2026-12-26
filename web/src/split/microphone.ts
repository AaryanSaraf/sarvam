import { Problem } from "./api";

export type Listening = {
  /** For drawing the sound. */
  sound: AnalyserNode;
  /** Stops the microphone and waits for the last words. */
  finish: () => void;
  /** Stops and forgets. */
  cancel: () => void;
};

type Handlers = {
  /** Everything up to the last pause, then what's being said now. */
  words: (before: string, now: string) => void;
  /** Called once, with everything that was heard. */
  end: (text: string) => void;
  problem: (message: string) => void;
};

const withWorklet = new WeakSet<AudioContext>();
const LONGEST_WAIT_FOR_LAST_WORDS = 6000;

/** Listens until told to stop, and passes on words as they're heard. Sound only goes to our server. */
export async function listen(splitId: string, audio: AudioContext, on: Handlers): Promise<Listening> {
  const stream = await openMicrophone();
  try {
    if (!withWorklet.has(audio)) {
      await audio.audioWorklet.addModule("/microphone.js");
      withWorklet.add(audio);
    }
  } catch {
    for (const track of stream.getTracks()) track.stop();
    throw new Problem("This browser can’t send sound. Type it instead.");
  }

  const microphone = audio.createMediaStreamSource(stream);
  const recorder = new AudioWorkletNode(audio, "microphone", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
  const sound = audio.createAnalyser();
  sound.fftSize = 512;
  microphone.connect(sound);
  microphone.connect(recorder);

  const address = new URL(`/api/splits/${splitId}/listen`, location.href);
  address.protocol = address.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(address);

  const parts = new Map<number, string>();
  // What's said before the connection opens is kept, so the first word isn't lost
  let waiting: ArrayBuffer[] = [];
  let ended = false;
  let giveUp: ReturnType<typeof setTimeout> | undefined;
  const inOrder = () => [...parts.keys()].sort((a, b) => a - b).map((part) => parts.get(part) ?? "");
  const heard = () => inOrder().join(" ").trim();

  function stopMicrophone() {
    recorder.port.onmessage = null;
    microphone.disconnect();
    for (const track of stream.getTracks()) track.stop();
  }
  function end(report?: () => void) {
    if (ended) return;
    ended = true;
    clearTimeout(giveUp);
    stopMicrophone();
    socket.close();
    report?.();
  }

  recorder.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(data);
    else waiting.push(data);
  };
  socket.onopen = () => {
    for (const chunk of waiting) socket.send(chunk);
    waiting = [];
    if (giveUp) socket.send("done");
  };
  socket.onmessage = ({ data }: MessageEvent<string>) => {
    const message = JSON.parse(data) as { part: number; text: string; done?: true; problem?: string };
    if (message.done) end(() => on.end(heard()));
    else if (message.problem) end(() => (heard() ? on.end(heard()) : on.problem(message.problem as string)));
    else {
      parts.set(message.part, message.text);
      const said = inOrder();
      on.words(said.slice(0, -1).join(" ").trim(), said.at(-1) ?? "");
    }
  };
  // Dropped halfway: use what was heard so far
  socket.onclose = () =>
    end(() => (heard() ? on.end(heard()) : on.problem("The connection dropped. Try again, or type it instead.")));

  return {
    sound,
    finish() {
      if (ended || giveUp) return;
      stopMicrophone();
      giveUp = setTimeout(() => end(() => on.end(heard())), LONGEST_WAIT_FOR_LAST_WORDS);
      if (socket.readyState === WebSocket.OPEN) socket.send("done");
    },
    cancel: () => end(),
  };
}

async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices) throw new Problem("The microphone only works on a secure (https) page. Type it instead.");
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    const reason = error instanceof DOMException ? error.name : "";
    if (reason === "NotAllowedError")
      throw new Problem("The microphone is blocked. Allow it in your browser’s settings for this site, or type it instead.");
    if (reason === "NotFoundError") throw new Problem("No microphone was found. Type it instead.");
    throw new Problem("The microphone couldn’t start. Another app may be using it.");
  }
}
