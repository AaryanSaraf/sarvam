import { SendHorizontal, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { RoundButton } from "../ui/buttons";

type Props = {
  /** What's in the box to begin with, and again whenever it changes. */
  start: string;
  /** An example, shown while it's empty. */
  example: string;
  onSend: (text: string) => void;
  /** Without it, the box is always there. */
  onClose?: () => void;
  disabled?: boolean;
  isOnBlack?: boolean;
};

/** Typing goes the same way as talking. */
export function TypeIt({ start, example, onSend, onClose, disabled, isOnBlack }: Props) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLTextAreaElement>(null);
  const opens = !!onClose;
  useEffect(() => {
    if (opens) box.current?.focus();
  }, [opens]);
  useEffect(() => {
    setText(start);
    if (start) box.current?.focus();
  }, [start]);

  function send() {
    if (!text.trim() || disabled) return;
    onSend(text.trim());
    setText("");
  }
  function onKeyDown(event: KeyboardEvent) {
    // Enter also picks a word while typing in some Indian language keyboards
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
    if (event.key === "Escape") onClose?.();
  }

  const paper = isOnBlack ? "bg-voice-raised text-on-voice placeholder:text-on-voice-muted" : "bg-sheet shadow-button placeholder:text-muted";
  return (
    <div className="flex items-end gap-2.5">
      {onClose && <RoundButton label="Stop typing" icon={X} size="medium" onClick={onClose} />}
      <textarea
        ref={box}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        maxLength={4000}
        enterKeyHint="send"
        aria-label="What happened"
        placeholder={example}
        className={`field-sizing-content max-h-32 min-h-13 min-w-0 flex-1 resize-none rounded-[1.625rem] px-5 py-3 text-lg/7 ${paper}`}
      />
      <RoundButton label="Send" icon={SendHorizontal} look="brand" size="medium" onClick={send} disabled={!text.trim() || disabled} />
    </div>
  );
}
