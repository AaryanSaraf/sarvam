import { Keyboard, Mic, SendHorizontal, Square, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { View } from "./api";
import type { Split } from "./useSplit";
import { useTalk } from "./useTalk";
import { VoiceLine } from "./VoiceLine";

/** Where you say what happened and hear what we make of it. Typing goes the same way as talking. */
export function Dock({ view, split }: { view: View; split: Split }) {
  const talk = useTalk(view.id, split.say);
  const [typing, setTyping] = useState(false);
  const { phase } = talk;
  const isHearing = phase === "starting" || phase === "listening" || phase === "finishing";
  const problem = talk.problem || split.problem;

  return (
    <section
      aria-label="Tell PaiSay about the bill"
      data-dock
      className="fixed inset-x-0 bottom-0 z-10 bg-background pb-[env(safe-area-inset-bottom)] lg:static lg:mt-10"
    >
      <div className={phase === "speaking" ? "text-text" : "text-accent"}>
        <VoiceLine sound={talk.sound} />
      </div>
      <div className="mx-auto max-w-lg px-4 pt-4 pb-3 lg:px-0">
        {isHearing || phase === "thinking" ? <Words text={talk.words} phase={phase} /> : <Reply view={view} talk={talk} />}
        {problem && (
          <p role="alert" className="mt-2 text-money-owed">
            {problem}
            {talk.unsent && (
              <button
                type="button"
                onClick={() => talk.submit(talk.unsent)}
                className="ml-2 min-h-11 font-medium text-text underline underline-offset-4"
              >
                Send it again
              </button>
            )}
          </p>
        )}
        {typing && !isHearing ? (
          <TypeIt
            busy={phase === "thinking"}
            onSend={talk.submit}
            onClose={() => setTyping(false)}
            start={talk.unsent}
          />
        ) : (
          <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            {isHearing ? (
              <button type="button" onClick={talk.cancel} className={side}>
                <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
                Cancel
              </button>
            ) : (
              <button type="button" onClick={() => setTyping(true)} disabled={phase === "thinking"} className={side}>
                <Keyboard className="size-5" strokeWidth={1.75} aria-hidden="true" />
                Type
              </button>
            )}
            <button
              type="button"
              onClick={isHearing ? talk.finish : talk.start}
              disabled={phase === "thinking" || phase === "finishing"}
              aria-label={isHearing ? "Done talking" : "Talk"}
              className="flex size-16 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-50"
            >
              {isHearing ? (
                <Square className="size-6 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="size-7" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
            {!isHearing && (
              <button
                type="button"
                onClick={split.undo}
                disabled={!view.can_undo || split.busy}
                className={side}
              >
                <Undo2 className="size-5" strokeWidth={1.75} aria-hidden="true" />
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const side =
  "flex h-12 items-center justify-center gap-2 rounded-full bg-raised px-4 font-medium hover:opacity-80 disabled:text-muted disabled:opacity-60";

/** What's being heard, as it's heard. */
function Words({ text, phase }: { text: string; phase: string }) {
  const box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (box.current && text) box.current.scrollTop = box.current.scrollHeight;
  }, [text]);

  return (
    <div className="min-h-16">
      <p ref={box} className="max-h-[4.875rem] overflow-y-auto text-xl/6.5 font-medium">
        {text || <span className="text-muted">{phase === "starting" ? "Opening the microphone…" : "I’m listening…"}</span>}
      </p>
      <p role="status" className={phase === "thinking" ? "mt-1 text-muted" : "sr-only"}>
        {phase === "thinking" ? "Working out who had what…" : phase === "listening" ? "Listening" : ""}
      </p>
    </div>
  );
}

function Reply({ view, talk }: { view: View; talk: ReturnType<typeof useTalk> }) {
  const { heard, reply, language, topic } = view.talk;
  const isNew = !heard && view.draft.items.every((item) => !Object.keys(item.had).length);
  return (
    <div className="flex min-h-16 items-start gap-2">
      <div className="min-w-0 flex-1">
        {reply && heard && <p className="mb-0.5 truncate text-muted">You said: {heard}</p>}
        <p
          role="status"
          lang={reply ? language : "en-IN"}
          className={`max-h-[6.5rem] overflow-y-auto text-xl/6.5 font-medium ${topic === "unclear" ? "text-accent" : ""}`}
        >
          {reply || view.next}
        </p>
        {isNew && <p className="mt-1 text-muted">{example(view)}</p>}
      </div>
      <button
        type="button"
        onClick={talk.toggleMuted}
        aria-pressed={!talk.muted}
        aria-label="Read replies aloud"
        className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-text"
      >
        {talk.muted ? (
          <VolumeX className="size-5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Volume2 className="size-5" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

/** Something they could say about this very bill. */
function example({ draft }: View): string {
  const [first, second] = draft.items.map((item) => item.name);
  const dishes = second ? `We all shared the ${first}, the ${second} was Priya’s` : `Priya and I shared the ${first ?? "bill"}`;
  return `For example, “${dishes}, and we got 10% off.”`;
}

function TypeIt({
  busy,
  start,
  onSend,
  onClose,
}: {
  busy: boolean;
  start: string;
  onSend: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);

  function send() {
    if (!text.trim() || busy) return;
    onSend(text.trim());
    setText("");
  }
  function onKeyDown(event: KeyboardEvent) {
    // Enter also picks a word while typing in some Indian language keyboards
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
    if (event.key === "Escape") onClose();
  }

  return (
    <div className="mt-4 flex items-end gap-2">
      <button
        type="button"
        onClick={onClose}
        aria-label="Stop typing"
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-raised hover:opacity-80"
      >
        <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <textarea
        ref={box}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        maxLength={4000}
        aria-label="What happened with the bill"
        placeholder="Rahul had 2 naan"
        className="field-sizing-content max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl bg-raised px-4 py-2.5 text-lg placeholder:text-muted"
      />
      <button
        type="button"
        onClick={send}
        disabled={!text.trim() || busy}
        aria-label="Send"
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-50"
      >
        <SendHorizontal className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
