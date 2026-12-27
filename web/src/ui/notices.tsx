import { Check, Copy } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { inWords } from "@shared/server";

import { mainButton, QuietButton, quietButton } from "./buttons";
import { Sheet } from "./Sheet";

type Toast = { text: string; undo?: () => void };
type Question = { title: string; text: string; yes: string; no: string; onYes: () => void };
type Message = string | undefined | Promise<string | undefined>;
type Notices = {
  /** Says that something was done, with a way to take it back. It stays when the page changes. */
  toast: (message: Toast) => void;
  /** Asks before something that can't be undone. */
  ask: (question: Question) => void;
  /** Sends a message to friends, the way this device does that. Nothing happens without a message. */
  share: (getMessage: () => Message) => Promise<void>;
};

const NoticesContext = createContext<Notices | undefined>(undefined);
export function useNotices(): Notices {
  const notices = useContext(NoticesContext);
  if (!notices) throw new Error("useNotices goes inside NoticesProvider");
  return notices;
}

const TOAST_STAYS = 7000;

export function NoticesProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Toast & { key: number }>();
  const [question, setQuestion] = useState<Question>();
  const [message, setMessage] = useState<string>();

  const toast = useCallback((next: Toast) => setShown((last) => ({ ...next, key: (last?.key ?? 0) + 1 })), []);
  const share = useCallback(
    async (getMessage: () => Message) => {
      try {
        const text = await getMessage();
        if (!text) return;
        // Computers have a share menu too, but WhatsApp usually isn't in it
        if (navigator.share && matchMedia("(pointer: coarse)").matches)
          await navigator.share({ text }).catch((error: Error) => error.name === "AbortError" || setMessage(text));
        else setMessage(text);
      } catch (error) {
        toast({ text: inWords(error) });
      }
    },
    [toast],
  );
  const notices = useRef({ toast, ask: setQuestion, share });

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(undefined), TOAST_STAYS);
    return () => clearTimeout(timer);
  }, [shown]);

  return (
    <NoticesContext value={notices.current}>
      {children}
      {/* Above the microphone on a phone, so that can still be reached */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+9.5rem)] z-20 flex justify-center beside:bottom-6 beside:right-96"
      >
        {shown && (
          <p key={shown.key} className="pointer-events-auto flex min-h-13 animate-rise items-center gap-4 rounded-[1.625rem] bg-voice py-2 pr-2 pl-5.5 font-semibold text-on-voice shadow-paper">
            <span className={`pt-0.5 ${shown.undo ? "" : "pr-3.5"}`}>{shown.text}</span>
            {shown.undo && (
              <button
                type="button"
                onClick={() => {
                  setShown(undefined);
                  shown.undo?.();
                }}
                className="min-h-10 rounded-full bg-voice-raised px-4 pt-0.5 hover:brightness-125"
              >
                Undo
              </button>
            )}
          </p>
        )}
      </div>
      {question && <Ask {...question} onClose={() => setQuestion(undefined)} />}
      {message !== undefined && <ShareSheet message={message} onClose={() => setMessage(undefined)} />}
    </NoticesContext>
  );
}

function Ask({ title, text, yes, no, onYes, onClose }: Question & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby="ask-title"
      aria-describedby="ask-text"
      onClose={onClose}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-sheet bg-sheet p-6 text-text shadow-paper backdrop:bg-scrim"
    >
      <h2 id="ask-title" className="text-xl/7 font-bold tracking-tight text-balance">
        {title}
      </h2>
      <p id="ask-text" className="mt-2 text-pretty text-muted">
        {text}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <QuietButton autoFocus onClick={() => dialog.current?.close()}>
          {no}
        </QuietButton>
        <QuietButton
          className="text-money-owed"
          onClick={() => {
            dialog.current?.close();
            onYes();
          }}
        >
          {yes}
        </QuietButton>
      </div>
    </dialog>
  );
}

/** For a computer, where a message is usually pasted somewhere. */
function ShareSheet({ message, onClose }: { message: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      // Without permission they can still select it
    }
  }
  return (
    <Sheet title="Send this" onClose={onClose}>
      <p className="max-h-60 overflow-y-auto rounded-xl bg-raised p-4 break-words whitespace-pre-line select-text">{message}</p>
      <button type="button" onClick={copy} className={`${mainButton} mt-4 gap-2.5`}>
        {copied ? <Check className="size-5.5" aria-hidden="true" /> : <Copy className="size-5.5" aria-hidden="true" />}
        <span role="status">{copied ? "Copied" : "Copy the message"}</span>
      </button>
      <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={`${quietButton} mt-3 w-full justify-center`}>
        Send on WhatsApp
      </a>
    </Sheet>
  );
}
