import { Keyboard, Mic, SendHorizontal, Square, Volume2, VolumeX, X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { quietButton, RoundButton } from "../components/buttons";
import { Coin } from "../components/Coin";
import type { View } from "./api";
import type { Split } from "./useSplit";
import type { Talking } from "./useTalk";
import { VoiceEdge } from "./VoiceEdge";

type Props = {
  view: View;
  split: Split;
  talk: Talking;
  /** Something to do besides talking, on PaiSay's side of the panel. It keeps the panel black. */
  action?: ReactNode;
  /** A smaller thing to do while nobody is talking. */
  aside?: ReactNode;
};

/** Where you say what happened and hear what we make of it. Its colour shows whose turn it is:
 * yellow is you, black is PaiSay, and a flat line means nobody is talking. */
export function VoicePanel(props: Props) {
  const { view, talk } = props;
  const [typing, setTyping] = useState(false);
  const panel = useKeptFocus();

  // What's said out loud isn't read out as well: the microphone may be open by then
  const said = talk.phase === "thinking" ? "Working it out…" : talk.phase === "idle" && talk.isSilent ? view.talk.reply : "";
  return (
    <div ref={panel} className="contents">
      <p role="status" lang={talk.phase === "idle" ? spoken(view) : "en-IN"} className="sr-only">
        {said}
      </p>
      <Turn {...props} typing={typing} setTyping={setTyping} />
    </div>
  );
}

/** Each turn swaps the buttons, so the one just pressed disappears. This moves the keyboard and
 * screen readers on to the main button of the new turn instead of back to the top of the page. */
function useKeptFocus() {
  const panel = useRef<HTMLDivElement>(null);
  const wasInside = useRef(false);
  useEffect(() => {
    const onFocus = ({ target }: FocusEvent) => {
      wasInside.current = !!panel.current?.contains(target as Node);
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  useLayoutEffect(() => {
    if (!wasInside.current || document.activeElement !== document.body) return;
    panel.current?.querySelector<HTMLElement>("[data-main]:not(:disabled)")?.focus({ preventScroll: true });
  });
  return panel;
}

function Turn({ view, split, talk, action, aside, typing, setTyping }: Props & { typing: boolean; setTyping: (typing: boolean) => void }) {
  const { phase } = talk;
  const problem = talk.problem || split.problem;

  if (phase === "starting" || phase === "listening" || phase === "finishing") return <You talk={talk} />;
  if (phase === "thinking" || phase === "speaking" || (action && !typing && !problem))
    return <PaiSay view={view} talk={talk} action={action} />;

  return (
    <Panel className="bg-background pt-4">
      <Line mood="quiet" text={problem || view.talk.reply || view.next.text} language={problem ? "en-IN" : spoken(view)} alert={!!problem}>
        {talk.unsent && !typing && (
          <button type="button" onClick={() => talk.submit(talk.unsent)} className={`${quietButton} mt-3`}>
            Send it again
          </button>
        )}
        {!problem && <Aside view={view} />}
        {!problem && aside}
      </Line>
      {typing ? (
        <TypeIt onSend={talk.submit} onClose={() => setTyping(false)} start={talk.unsent} />
      ) : (
        <div className="relative -mx-6 mt-4 flex items-center justify-center gap-[min(2.25rem,9vw)] px-6">
          <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-text" aria-hidden="true" />
          <Mute talk={talk} look="paper" />
          <MicButton onClick={talk.start} className="size-[min(4.75rem,24vw)] bg-brand text-on-brand" />
          <RoundButton label="Type instead" icon={Keyboard} size="large" className="relative" onClick={() => setTyping(true)} />
        </div>
      )}
    </Panel>
  );
}

function Panel({ className, children }: { className: string; children: ReactNode }) {
  return (
    <section
      aria-label="Talk to PaiSay"
      className={`relative z-10 flex-none px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sideways:flex sideways:w-88 sideways:flex-col sideways:justify-end ${className}`}
    >
      {children}
    </section>
  );
}

/** Long sentences get smaller letters, so the bill stays in view. */
const size = (text: string) => (text.length > 55 ? "text-[1.25rem]/7" : "text-[1.5625rem]/8.25");
const spoken = (view: View) => (view.talk.reply ? view.talk.language : "en-IN");

function You({ talk }: { talk: Talking }) {
  const { before, now } = talk.words;
  const box = useRef<HTMLParagraphElement>(null);
  // Every new word moves it down
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [before, now]);

  return (
    <Panel className="bg-brand pt-0.5 text-on-brand [--focus:var(--on-brand)]">
      <VoiceEdge sound={talk.sound} whose="you" />
      <p
        ref={box}
        className={`mb-4 max-h-33 min-h-8.25 overflow-y-auto font-semibold tracking-tight ${size(before + now)}`}
        aria-live="off"
      >
        {before && <span className="text-on-brand-muted">{before} </span>}
        {now || (!before && <span className="text-on-brand-muted">{talk.phase === "starting" ? "Opening the microphone…" : "I’m listening…"}</span>)}
      </p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          data-main
          onClick={talk.finish}
          disabled={talk.phase !== "listening"}
          aria-label="Done talking"
          title="Done talking"
          className="flex size-17 shrink-0 items-center justify-center rounded-full bg-voice text-brand transition-transform duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-60"
        >
          <Square className="size-6 fill-current" aria-hidden="true" />
        </button>
        <p role="status" className="flex-1 text-on-brand-muted">
          {talk.phase === "finishing" ? "Getting the last words…" : "Stops when you pause"}
        </p>
        <RoundButton label="Cancel" icon={X} look="clear" size="medium" onClick={talk.cancel} />
      </div>
    </Panel>
  );
}

function PaiSay({ view, talk, action }: { view: View; talk: Talking; action?: ReactNode }) {
  const { phase } = talk;
  const isThinking = phase === "thinking";
  const text = isThinking ? "Working it out…" : view.talk.reply || view.next.text;

  return (
    <Panel className="bg-voice pt-0.5 text-on-voice">
      <VoiceEdge sound={talk.sound} whose="paisay" />
      <Line mood={isThinking ? "thinking" : phase === "speaking" ? "talking" : "quiet"} text={text} language={isThinking ? "en-IN" : spoken(view)}>
        {isThinking && <p className="mt-1 line-clamp-2 text-on-voice-muted">“{talk.words.now}”</p>}
      </Line>
      <div className="mt-5 flex items-center gap-3">
        {action && !isThinking ? (
          <>
            <div className="flex-1">{action}</div>
            <MicButton onClick={talk.start} className="size-17 bg-voice-raised text-on-voice" />
          </>
        ) : (
          <>
            <MicButton onClick={talk.start} disabled={isThinking} className="size-17 bg-brand text-on-brand" />
            <p className="flex-1 pl-1 text-pretty text-on-voice-muted">
              {phase === "speaking" && view.talk.topic !== "done" && "Just answer. The mic opens when I finish."}
            </p>
            <Mute talk={talk} look="voice" />
          </>
        )}
      </div>
    </Panel>
  );
}

function Line({
  mood,
  text,
  language,
  alert,
  children,
}: {
  mood: "quiet" | "talking" | "thinking";
  text: string;
  language: string;
  alert?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3.5">
      <Coin mood={mood} />
      <div className="min-w-0 flex-1">
        <p
          role={alert ? "alert" : undefined}
          lang={language}
          className={`max-h-[min(10.5rem,27dvh)] overflow-y-auto pt-1 font-semibold tracking-tight text-balance ${size(text)}`}
        >
          {text}
        </p>
        {children}
      </div>
    </div>
  );
}

/** An example of what to say, or what we heard last. */
function Aside({ view }: { view: View }) {
  const { heard, reply } = view.talk;
  if (reply && heard) return <p className="mt-0.5 truncate text-muted">You said “{heard}”</p>;
  if (view.next.topic !== "start") return null;
  const [first, second] = view.draft.items.map((item) => item.name);
  return (
    <p className="mt-0.5 text-balance text-muted">
      “{first ?? "Paneer"} सबने share किया{second && `, ${second} Rahul का था`}”
    </p>
  );
}

function MicButton({ onClick, disabled, className }: { onClick: () => void; disabled?: boolean; className: string }) {
  return (
    <button
      type="button"
      data-main
      onClick={onClick}
      disabled={disabled}
      aria-label="Talk"
      title="Talk"
      className={`relative flex shrink-0 items-center justify-center rounded-full transition-transform duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-40 ${className}`}
    >
      <Mic className="size-7.5" aria-hidden="true" />
    </button>
  );
}

function Mute({ talk, look }: { talk: Talking; look: "paper" | "voice" }) {
  return (
    <RoundButton
      label="Say replies out loud"
      icon={talk.muted ? VolumeX : Volume2}
      look={look}
      size={look === "paper" ? "large" : "medium"}
      className="relative"
      aria-pressed={!talk.muted}
      onClick={talk.toggleMuted}
    />
  );
}

/** Typing goes the same way as talking. */
function TypeIt({ start, onSend, onClose }: { start: string; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);

  function send() {
    if (!text.trim()) return;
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
    <div className="mt-4 flex items-end gap-2.5">
      <RoundButton label="Stop typing" icon={X} size="medium" onClick={onClose} />
      <textarea
        ref={box}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        maxLength={4000}
        aria-label="What happened with the bill"
        placeholder="Rahul had 2 naan"
        className="field-sizing-content max-h-32 min-h-13 min-w-0 flex-1 resize-none rounded-[1.625rem] bg-sheet px-5 py-3 text-lg/7 shadow-button placeholder:text-muted"
      />
      <button
        type="button"
        onClick={send}
        disabled={!text.trim()}
        aria-label="Send"
        title="Send"
        className="flex size-13 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand transition-transform duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-40"
      >
        <SendHorizontal className="size-6" aria-hidden="true" />
      </button>
    </div>
  );
}
