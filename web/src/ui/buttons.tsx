import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Link } from "wouter";

const looks = {
  paper: "bg-sheet text-text shadow-button hover:bg-raised",
  voice: "bg-voice-raised text-on-voice hover:brightness-125",
  brand: "bg-brand text-on-brand hover:brightness-105",
  clear: "hover:bg-text/8",
};
// Three large ones have to fit side by side, even with very large text
const sizes = { small: "size-11", medium: "size-13", large: "size-[min(3.5rem,18vw)]", main: "size-17", huge: "size-[min(4.75rem,24vw)]" };
type Look = { label: string; icon: LucideIcon; look?: keyof typeof looks; size?: keyof typeof sizes };

const settles = "transition-[scale,background-color,filter] duration-200 ease-(--ease-settle)";
const round = (look: keyof typeof looks, size: keyof typeof sizes, extra = "") =>
  `relative flex shrink-0 items-center justify-center rounded-full active:scale-95 disabled:opacity-40 ${settles} ${looks[look]} ${sizes[size]} ${extra}`;
const drawn = (size: keyof typeof sizes) => (size === "main" || size === "huge" ? "size-7.5" : "size-[1.4rem]");

/** A round button with a picture on it. `label` is what it's called out loud. */
export function RoundButton({ label, icon: Icon, look = "paper", size = "small", className, ...button }: Look & ComponentProps<"button">) {
  return (
    <button type="button" aria-label={label} title={label} className={round(look, size, className)} {...button}>
      <Icon className={drawn(size)} aria-hidden="true" />
    </button>
  );
}

export function RoundLink({ label, icon: Icon, look = "paper", size = "small", to, className }: Look & { to: string; className?: string }) {
  return (
    <Link href={to} aria-label={label} title={label} className={round(look, size, className)}>
      <Icon className={drawn(size)} aria-hidden="true" />
    </Link>
  );
}

/** A whole row that opens something. */
export const row = "rounded-xl text-left -outline-offset-2 hover:bg-raised/60 active:bg-raised";

/** The one thing to do next. */
export const mainButton = `flex min-h-15 w-full items-center justify-center rounded-full bg-brand px-6 pt-0.5 text-center text-xl font-semibold text-on-brand hover:brightness-105 active:scale-[0.98] disabled:opacity-50 ${settles}`;

/** Something you could do. */
export const quietButton =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 pt-1 pb-0.5 text-left font-medium hover:bg-line active:bg-tear disabled:opacity-50";

export function QuietButton({ icon: Icon, children, className = "", ...button }: { icon?: LucideIcon } & ComponentProps<"button">) {
  return (
    <button type="button" className={`${quietButton} ${className}`} {...button}>
      {Icon && <Icon className="-mt-0.5 size-4.5 shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
