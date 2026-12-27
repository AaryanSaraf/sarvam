import { ChevronLeft, type LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "wouter";

import { QuietButton, RoundButton, RoundLink } from "./buttons";

/** The name of the browser tab. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} - PaiSay` : "PaiSay";
  }, [title]);
}

type Back = { to: string } | { onBack: () => void };

/** The top of a page: a way back, what it is, and what can be done with it. */
export function Header({
  title = "",
  back,
  label = "Back",
  icon = ChevronLeft,
  isHere,
  className = "max-w-2xl wide:px-8",
  children,
}: {
  title?: string;
  back: Back;
  label?: string;
  icon?: LucideIcon;
  /** The list on the left of a wide screen is the way back already. */
  isHere?: boolean;
  /** As wide as what's under it. */
  className?: string;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    // The button that led here is gone, so the keyboard and screen readers go on from the top
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, []);
  const button = { label, icon, className: isHere ? "wide:hidden" : "" };
  return (
    <header className={`mx-auto flex w-full flex-none items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 wide:pt-6 ${isHere && !children && !title ? "wide:hidden" : ""} ${className}`}>
      {"to" in back ? <RoundLink {...button} to={back.to} /> : <RoundButton {...button} onClick={back.onBack} />}
      <h1 ref={heading} tabIndex={-1} className="min-w-0 flex-1 truncate pt-0.5 text-[1.3125rem]/7 font-bold tracking-tight outline-none">
        {title}
      </h1>
      {children}
    </header>
  );
}

/** A page with nothing on it yet: still opening, or it couldn't be. */
export function Opening({ problem, onRetry }: { problem: string; onRetry?: () => void }) {
  return (
    <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
      {/* Nothing for the first moment, because it's usually quicker than reading "Opening" */}
      <p role={problem ? "alert" : "status"} className={`text-lg text-balance text-muted ${problem ? "" : "animate-late"}`}>
        {problem || "Opening…"}
      </p>
      {problem && onRetry && <QuietButton onClick={onRetry}>Try again</QuietButton>}
    </div>
  );
}

/** Goes to a page and remembers this one, for the way back from it. */
export function useGo() {
  const [here, navigate] = useLocation();
  return (to: string, options: { replace?: boolean } & Then = {}) => {
    const { replace, ...then } = options;
    // A page that's being replaced isn't one to come back to
    const from = replace ? cameFrom() : here;
    navigate(to, { replace, state: { from, ...then } });
  };
}

/** Back to the page they came from, or `instead` when this one was opened from outside. */
export function useBack(instead: string) {
  const [, navigate] = useLocation();
  const to = cameFrom() ?? instead;
  return { to, leave: () => navigate(to) };
}

/** What the next page should do by itself: answer out loud what they just said, or open the microphone. */
type Then = { speak?: boolean; listen?: boolean };

const state = () => history.state as ({ from?: string } & Then) | null;
const cameFrom = () => state()?.from;

/** Only once, so going back to the page or reloading it doesn't start talking. */
export function useThen(): Then {
  const [then] = useState<Then>(() => state() ?? {});
  useEffect(() => {
    const { speak, listen, ...rest } = state() ?? {};
    if (speak || listen) history.replaceState(rest, "");
  }, []);
  return then;
}
