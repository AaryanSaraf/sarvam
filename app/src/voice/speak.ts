import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { File, Paths } from "expo-file-system";

import { getReply } from "../server";

type Handlers = {
  /** How loud it is, from 0 to 1. */
  level?: (level: number) => void;
  /** `spoken` is false when it couldn't be played. The reply is on screen anyway. */
  end?: (spoken: boolean) => void;
};

// Music stops while we talk and listen, and goes on after
setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix", allowsRecording: true }).catch(() => undefined);

let replies = 0;

/** Says the last reply out loud. `path` is a split's, or Home's. Returns a way to stop it. */
export function speak(path: string, on: Handlers = {}): () => void {
  let stopped = false;
  let player: AudioPlayer | undefined;
  // A new name each time, because the player may keep the last one in memory
  const file = new File(Paths.cache, `reply-${++replies}.mp3`);

  function stop() {
    if (stopped) return;
    stopped = true;
    player?.remove();
    on.level?.(0);
    try {
      if (file.exists) file.delete();
    } catch {
      // Android clears this folder by itself when it needs the room
    }
  }
  function end(spoken: boolean) {
    if (stopped) return;
    stop();
    on.end?.(spoken);
  }

  async function play() {
    const sound = await getReply(path);
    if (stopped) return;
    await file.write(new Uint8Array(sound));
    if (stopped) return;
    player = createAudioPlayer({ uri: file.uri });
    player.addListener("playbackStatusUpdate", ({ didJustFinish }) => didJustFinish && end(true));
    if (on.level) {
      player.addListener("audioSampleUpdate", ({ channels }) => {
        const frames = channels[0]?.frames ?? [];
        const sum = frames.reduce((all, frame) => all + frame * frame, 0);
        on.level?.(Math.min(Math.sqrt(sum / (frames.length || 1)) * 3, 1));
      });
      player.setAudioSamplingEnabled(true);
    }
    player.play();
  }
  play().catch(() => end(false));
  return stop;
}
