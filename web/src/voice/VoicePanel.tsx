import { Keyboard, Mic, Volume2, VolumeX, X } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Talking } from "@shared/useTalk";

import { mainButton, QuietButton, RoundButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import type { Someone } from "../ui/Face";
import { useIsBeside, useIsWide } from "../ui/useMedia";
import { Edge } from "./Edge";
import { Heard } from "./Heard";
import { TypeIt } from "./TypeIt";

type Props = {
  talk: Talking;
  /** What PaiSay said last, or would ask now. Empty when there's nothing to say yet. */
  text: string;
  language?: string;
  /** Smaller, under that. */
  aside?: ReactNode;
  /** What they could say, for when there's nothing else on the panel. */
  examples: string[];
  /** An example inside the box for typing. */
  example: string;
  /** What to do about what PaiSay said, like saving it. */
  action?: { label: string; onClick: () => void; busy?: boolean };
  known: Someone[];
  /** What goes next to the microphone, on paper or on black. */
  left?: (look: "paper" | "voice") => ReactNode;
  /** Bigger letters, for a page with nothing else to look at while they talk. */
  big?: boolean;
};

type Turn = "you" | "paisay" | "nobody";
type Part = Props & {
  turn: Turn;
  /** The microphone opened by itself, and they could still tap the button instead. */
  isWaiting: boolean;
  isTyping: boolean;
  setTyping: (typing: boolean) => void;
  send: (text: string) => void;
};

/** Whose turn it is: a flat line when nobody's talking, yellow when they are, black when PaiSay is.
 * Under the page on a phone, and down its right side where there's room. */
export function VoicePanel(props: Props) {
  const { talk, action, text, language } = props;
  const { phase, asked, words, problem } = talk;
  const [isTyping, setTyping] = useState(false);
  const isWide = useIsWide();
  const panel = useKeptFocus();

  const isOpen = phase === "starting" || phase === "listening" || phase === "finishing";
  // The question and its button stay until the first word, so there's still something to tap
  const isWaiting = isOpen && !!asked?.offers && !!action && !words.now && phase !== "finishing";
  const isPaiSays = isWaiting || phase === "thinking" || phase === "speaking" || (!!action && !isTyping && !problem);
  const turn: Turn = isOpen && !isWaiting ? "you" : isPaiSays ? "paisay" : "nobody";

  // What's said out loud isn't read out as well: the microphone may be open by then
  const wasSpoken = useRef(false);
  if (phase === "thinking") wasSpoken.current = false;
  if (phase === "speaking") wasSpoken.current = true;
  const readOut = phase === "thinking" ? "Working it out…" : phase === "idle" && !wasSpoken.current && !problem ? text : "";

  function send(text: string) {
    setTyping(false);
    talk.submit(text);
  }
  const part = { ...props, turn, isWaiting, isTyping, setTyping, send };
  return (
    <div ref={panel} className="contents">
      <p role="status" lang={language} className="sr-only">
        {readOut}
      </p>
      {isWide ? <Column {...part} /> : <Bar {...part} />}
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

const looks: Record<Turn, string> = {
  you: "bg-brand text-on-brand [--focus:var(--on-brand)]",
  paisay: "bg-voice text-on-voice [--focus:var(--brand)]",
  nobody: "bg-background",
};
const LISTENING = "I’m listening…";

/** On a computer. The microphone, the button and the box for typing stay where they are, whoever's turn it is. */
function Column(props: Part) {
  const { talk, turn, action, isWaiting, left, example, known, big, send } = props;
  const { phase, words, asked, unsent } = talk;
  const [filled, setFilled] = useState({ text: "", times: 0 });
  const isThinking = phase === "thinking";
  const look = turn === "paisay" ? "voice" : "paper";
  return (
    <section aria-label="Talk to PaiSay" className={`relative z-10 flex w-80 flex-none flex-col px-7 pt-8 pb-7 xl:w-96 xl:px-9 ${looks[turn]}`}>
      {turn === "nobody" ? (
        <span className="absolute inset-y-0 left-0 w-0.5 bg-text" aria-hidden="true" />
      ) : (
        <Edge side="left" level={talk.level} whose={turn} moving={phase === "listening" || phase === "speaking"} />
      )}
      <div className="flex min-h-0 flex-1 flex-col">
        {turn === "you" ? (
          <Heard
            {...words}
            known={known}
            instead={asked?.text || (phase === "starting" ? "Opening the microphone…" : LISTENING)}
            className={letters(words.before + words.now, big)}
          />
        ) : (
          <Words {...props} onExample={(text) => setFilled({ text, times: filled.times + 1 })} />
        )}
      </div>
      {turn === "paisay" && action && !isThinking && (
        <button type="button" onClick={action.onClick} disabled={action.busy} className={`${mainButton} mt-6`}>
          {action.label}
        </button>
      )}
      <div className="my-7 flex items-center justify-center gap-6">
        {turn === "you" ? (
          <>
            <span className="size-14" />
            <Done talk={talk} className="size-22" />
            <RoundButton label="Cancel" icon={X} look="clear" size="large" onClick={talk.cancel} />
          </>
        ) : (
          <>
            {left?.(look) ?? <span className="size-14" />}
            <MicButton talk={talk} isWaiting={isWaiting} className="size-22 bg-brand text-on-brand" />
            <Mute talk={talk} look={look} size="large" />
          </>
        )}
      </div>
      {turn === "you" ? (
        <p role="status" className="flex h-13 items-center justify-center text-center text-on-brand-muted">
          {phase === "finishing" ? "Getting the last words…" : "Stops when you pause"}
        </p>
      ) : (
        <TypeIt key={filled.times} start={unsent || filled.text} example={example} onSend={send} disabled={isThinking} isOnBlack={turn === "paisay"} />
      )}
    </section>
  );
}

/** On a phone, and next to the page when the phone is on its side. */
function Bar(props: Part) {
  const { talk, turn, action, isWaiting, isTyping, setTyping, send, left, example, examples, known, big, text } = props;
  const { phase, words, asked, problem } = talk;
  const side = useIsBeside() ? "left" : "top";
  const isThinking = phase === "thinking";
  const [hint] = examples;
  return (
    <section
      aria-label="Talk to PaiSay"
      className={`relative z-10 flex-none px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] beside:flex beside:w-88 beside:flex-col beside:justify-end ${turn === "nobody" ? "pt-4" : "pt-0.5"} ${looks[turn]}`}
    >
      {turn !== "nobody" && <Edge side={side} level={talk.level} whose={turn} moving={phase === "listening" || phase === "speaking"} />}

      {turn === "you" && (
        <>
          <Heard
            {...words}
            known={known}
            instead={asked?.text || (phase === "starting" ? "Opening the microphone…" : LISTENING)}
            className={`${big ? "max-h-63" : "max-h-33"} ${letters(words.before + words.now, big)}`}
          />
          <div className="mt-4.5 flex items-center gap-4">
            <Done talk={talk} className="size-17" />
            <p role="status" className="flex-1 text-on-brand-muted">
              {phase === "finishing" ? "Getting the last words…" : "Stops when you pause"}
            </p>
            <RoundButton label="Cancel" icon={X} look="clear" size="medium" onClick={talk.cancel} />
          </div>
        </>
      )}

      {turn === "paisay" && (
        <>
          <Words {...props} />
          <div className="mt-5 flex items-center gap-3">
            {action && !isThinking ? (
              <>
                <button type="button" onClick={action.onClick} disabled={action.busy} className={`${mainButton} min-h-17 flex-1`}>
                  {action.label}
                </button>
                <RoundButton label="Type instead" icon={Keyboard} look="voice" size="medium" onClick={() => (talk.cancel(), setTyping(true))} />
                <MicButton talk={talk} isWaiting={isWaiting} className={`size-17 ${isWaiting ? "bg-brand text-on-brand" : "bg-voice-raised text-on-voice"}`} />
              </>
            ) : (
              <>
                <MicButton talk={talk} className="size-17 bg-brand text-on-brand" />
                <p className="flex-1 pl-1 text-pretty text-on-voice-muted">{phase === "speaking" && "Just answer. The mic opens when I finish."}</p>
                <Mute talk={talk} look="voice" size="medium" />
              </>
            )}
          </div>
        </>
      )}

      {turn === "nobody" && (
        <>
          {problem || text ? <Words {...props} /> : hint && !isTyping && <p className="text-center text-balance text-muted">Try “{hint}”</p>}
          <div className="mt-4">
            {isTyping ? (
              <TypeIt start={talk.unsent} example={example} onSend={send} onClose={() => setTyping(false)} />
            ) : (
              <div className="relative -mx-6 flex items-center justify-center gap-[min(2.25rem,9vw)] px-6">
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-text" aria-hidden="true" />
                {left?.("paper") ?? <Mute talk={talk} look="paper" size="large" />}
                <MicButton talk={talk} className="size-[min(4.75rem,24vw)] bg-brand text-on-brand" />
                <RoundButton label="Type instead" icon={Keyboard} size="large" onClick={() => setTyping(true)} />
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Long sentences get smaller letters, so what's above stays in view. */
function letters(text: string, big?: boolean): string {
  if (big && text.length <= 70) return "text-[1.875rem]/10.5";
  return text.length > (big ? 140 : 55) ? "text-[1.25rem]/7" : "text-[1.5625rem]/8.25";
}

/** PaiSay's words, next to its face. On a computer with nothing said yet, things to try. */
function Words({ talk, turn, text, language, aside, examples, onExample }: Part & { onExample?: (example: string) => void }) {
  const { phase, problem, unsent, words } = talk;
  const isThinking = phase === "thinking";
  const said = isThinking ? "Working it out…" : problem || text;
  if (!said)
    return (
      <>
        <h2 className="text-[1.5625rem]/8.25 font-bold tracking-tight text-balance">Say what you spent, in any Indian language</h2>
        <ul className="mt-5 space-y-2.5">
          {examples.map((example) => (
            <li key={example}>
              <button type="button" onClick={() => onExample?.(example)} title="Put this in the box below" className="rounded-2xl rounded-bl-md bg-raised px-4 py-2.5 text-left hover:bg-line">
                {example}
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  return (
    <div className="flex min-h-0 items-start gap-3.5">
      <Coin mood={isThinking ? "thinking" : phase === "speaking" ? "talking" : "quiet"} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch">
        <p
          role={problem && !isThinking ? "alert" : undefined}
          lang={problem || isThinking ? undefined : language}
          className={`max-h-[min(10.5rem,27dvh)] overflow-y-auto font-semibold tracking-tight wide:max-h-none ${letters(said)} ${said.length > 55 ? "pt-1.5" : "pt-1"}`}
        >
          {said}
        </p>
        {isThinking && words.now && <p className="mt-1 line-clamp-2 text-on-voice-muted wide:line-clamp-6">“{words.now}”</p>}
        {problem && !isThinking && unsent && (
          <p className="mt-3">
            <QuietButton onClick={() => talk.submit(unsent)}>Send it again</QuietButton>
          </p>
        )}
        {turn === "nobody" && !problem && aside}
      </div>
    </div>
  );
}

function MicButton({ talk, isWaiting, className }: { talk: Talking; isWaiting?: boolean; className: string }) {
  const label = isWaiting ? "Stop listening" : "Talk";
  return (
    <span className="relative shrink-0 rounded-full">
      {isWaiting && <span className="absolute inset-0 animate-ring rounded-full bg-brand" aria-hidden="true" />}
      <button
        type="button"
        data-main
        onClick={isWaiting ? talk.cancel : talk.start}
        disabled={talk.phase === "thinking"}
        aria-label={label}
        title={label}
        className={`relative flex items-center justify-center rounded-full transition-[scale,filter] duration-200 ease-(--ease-settle) hover:brightness-105 active:scale-95 disabled:opacity-40 ${className}`}
      >
        <Mic className="size-[40%]" aria-hidden="true" />
      </button>
    </span>
  );
}

function Done({ talk, className }: { talk: Talking; className: string }) {
  return (
    <button
      type="button"
      data-main
      onClick={talk.finish}
      disabled={talk.phase !== "listening"}
      aria-label="Done talking"
      title="Done talking"
      className={`flex shrink-0 items-center justify-center rounded-full bg-on-brand transition-[scale] duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-60 ${className}`}
    >
      <span className="size-6 rounded-md bg-brand" aria-hidden="true" />
    </button>
  );
}

function Mute({ talk, look, size }: { talk: Talking; look: "paper" | "voice"; size: "medium" | "large" }) {
  return (
    <RoundButton
      label={talk.muted ? "Replies are only shown. Read them aloud" : "Replies are read aloud. Only show them"}
      icon={talk.muted ? VolumeX : Volume2}
      look={look}
      size={size}
      onClick={talk.toggleMuted}
    />
  );
}
