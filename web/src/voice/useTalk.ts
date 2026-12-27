import { useEffect, useRef } from "react";
import { type Conversation, useTalk as useConversation } from "@shared/useTalk";

import { changeSettings, useSettings } from "../settings";
import { listen, speak } from "./sound";

const setMuted = (muted: boolean) => changeSettings({ muted });

/** A conversation with this browser's microphone and speaker. */
export function useTalk<Answer>(path: string, conversation: Conversation<Answer>) {
  const { muted } = useSettings();
  const talk = useConversation(path, conversation, { listen, speak, muted, setMuted });

  const latest = useRef(talk);
  latest.current = talk;
  useEffect(() => {
    // Nobody expects a microphone to stay open in a tab they've left, and phones turn it off by themselves
    const onHide = () => document.hidden && latest.current.finish();
    // Not when it's a form that Esc closes
    const onKey = ({ key }: KeyboardEvent) => {
      const { phase, cancel } = latest.current;
      if (key === "Escape" && phase !== "idle" && phase !== "thinking" && !document.querySelector("dialog[open]")) cancel();
    };
    document.addEventListener("visibilitychange", onHide);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("keydown", onKey);
      latest.current.cancel();
    };
  }, []);
  return talk;
}
