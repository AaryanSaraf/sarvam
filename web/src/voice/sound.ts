import { Blocked, connect, type Hearing, type Listening } from "@shared/listening";
import { getReply, Problem } from "@shared/server";
import type { Sound } from "@shared/useTalk";

let audio: AudioContext | undefined;
let hasWorklet = false;


/** Reports how loud it is, from 0 to 1, for every frame that's drawn. Returns a way to stop. */
function measure(context: AudioContext, source: AudioNode, level: (level: number) => void): () => void {
  const meter = context.createAnalyser();
  meter.fftSize = 512;
  source.connect(meter);
  const samples = new Float32Array(meter.fftSize);
  let frame = requestAnimationFrame(function look() {
    meter.getFloatTimeDomainData(samples);
    level(Math.min(Math.sqrt(samples.reduce((all, sample) => all + sample * sample, 0) / samples.length) * 7, 1));
    frame = requestAnimationFrame(look);
  });
  return () => {
    cancelAnimationFrame(frame);
    level(0);
  };
}

/** Listens until told to stop, and passes on words as they're heard. Sound only goes to our server. */
export async function listen(path: string, on: Hearing): Promise<Listening> {
  // Before waiting for anything, because browsers only let a tap or a key press turn sound on
  const context = (audio ??= new AudioContext());
  context.resume();
  const stream = await openMicrophone();
  const turnOff = () => {
    for (const track of stream.getTracks()) track.stop();
  };
  try {
    await context.resume();
    if (!hasWorklet) await context.audioWorklet.addModule("/microphone.js");
    hasWorklet = true;
  } catch {
    turnOff();
    throw new Problem("This browser can’t send sound. Type it instead.");
  }

  const microphone = context.createMediaStreamSource(stream);
  const recorder = new AudioWorkletNode(context, "microphone", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
  const stopMeasuring = measure(context, microphone, on.level);
  const line = connect(path, on, () => {
    recorder.port.onmessage = null;
    microphone.disconnect();
    stopMeasuring();
    turnOff();
  });
  recorder.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => line.send(data);
  microphone.connect(recorder);
  return line;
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
      throw new Blocked("The microphone is blocked. Allow it in your browser’s settings for this site, or type it instead.");
    if (reason === "NotFoundError") throw new Problem("No microphone was found. Type it instead.");
    throw new Problem("The microphone couldn’t start. Another app may be using it.");
  }
}

/** Says the last reply out loud. The reply is on screen anyway, so not being able to isn't a problem to report. */
export const speak: Sound["speak"] = (path, on) => {
  let stopped = false;
  let player: AudioBufferSourceNode | undefined;
  let stopMeasuring: (() => void) | undefined;

  function stop() {
    if (stopped) return;
    stopped = true;
    if (player) player.onended = null;
    player?.stop();
    stopMeasuring?.();
  }
  function end(spoken: boolean) {
    if (stopped) return;
    stop();
    on.end(spoken);
  }

  async function play() {
    const context = audio;
    if (context?.state !== "running") return end(false);
    const reply = await context.decodeAudioData(await getReply(path));
    if (stopped) return;
    player = context.createBufferSource();
    player.buffer = reply;
    player.connect(context.destination);
    stopMeasuring = measure(context, player, on.level);
    player.onended = () => end(true);
    player.start();
  }
  play().catch(() => end(false));
  return stop;
};
