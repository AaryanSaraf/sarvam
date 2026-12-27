import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { type Conversation, useTalk as useConversation } from "@shared/useTalk";

import { changeSettings, useSettings } from "../settings";
import { speak } from "./speak";
import { useMicrophone } from "./useMicrophone";

const setMuted = (muted: boolean) => changeSettings({ muted });

/** A conversation with this phone's microphone and speaker. */
export function useTalk<Answer>(path: string, conversation: Conversation<Answer>) {
  const listen = useMicrophone();
  const { muted } = useSettings();
  const talk = useConversation(path, conversation, { listen, speak, muted, setMuted });

  const isBusy = talk.phase !== "idle";
  useEffect(() => {
    if (!isBusy) return;
    activateKeepAwakeAsync("talk").catch(() => undefined);
    return () => {
      deactivateKeepAwake("talk").catch(() => undefined);
    };
  }, [isBusy]);

  const latest = useRef(talk);
  latest.current = talk;
  useEffect(() => {
    // Android stops the microphone when another app opens, and nobody expects to be talked to from there
    const watching = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      if (latest.current.phase === "listening") latest.current.finish();
      else if (latest.current.phase !== "thinking") latest.current.cancel();
    });
    return () => {
      watching.remove();
      latest.current.cancel();
    };
  }, []);
  return talk;
}
