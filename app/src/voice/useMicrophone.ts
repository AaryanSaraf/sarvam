import { requestRecordingPermissionsAsync, useAudioStream } from "expo-audio";
import { useRef } from "react";
import { Blocked, connect, type Hearing, type Listening } from "@shared/listening";

import { Problem } from "../server";
import { forServer, loudness } from "../sound";

/** Live voice from the phone's microphone. */
export function useMicrophone() {
  const hear = useRef<(samples: Int16Array, rate: number) => void>(undefined);
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: "int16",
    onBuffer: ({ data, sampleRate }) => hear.current?.(new Int16Array(data), sampleRate),
  });

  /** `path` is a split's, or Home's. */
  return async function listen(path: string, on: Hearing): Promise<Listening> {
    const allowed = await requestRecordingPermissionsAsync();
    if (!allowed.granted) {
      if (allowed.canAskAgain) throw new Problem("PaiSay needs the microphone to hear you. Or type it instead.");
      throw new Blocked("The microphone is blocked for PaiSay. Allow it in your phone’s settings, or type it instead.");
    }

    const mine = (samples: Int16Array, rate: number) => {
      on.level(Math.min(loudness(samples) * 7, 1));
      sound.add(samples, rate);
    };
    const line = connect(path, on, () => {
      if (hear.current !== mine) return;
      hear.current = undefined;
      stream.stop();
      on.level(0);
      sound.finish();
    });
    const sound = forServer((chunk) => line.send(chunk.buffer));

    try {
      hear.current = mine;
      await stream.start();
    } catch {
      line.cancel();
      throw new Problem("The microphone couldn’t start. Another app may be using it.");
    }
    return line;
  };
}
