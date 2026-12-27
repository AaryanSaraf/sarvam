import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Link } from "wouter";

const looks = {
  paper: "bg-sheet text-text shadow-button",
  voice: "bg-voice-raised text-on-voice",
  clear: "",
};
// Three large ones have to fit side by side, even with very large text
const sizes = { small: "size-11", medium: "size-13", large: "size-[min(3.5rem,18vw)]" };
type Look = { label: string; icon: LucideIcon; look?: keyof typeof looks; size?: keyof typeof sizes };

function round(look: keyof typeof looks, size: keyof typeof sizes, extra = "") {
  return `flex shrink-0 items-center justify-center rounded-full transition-transform duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-40 ${looks[look]} ${sizes[size]} ${extra}`;
}

/** A round button with a picture on it. `label` is what it's called out loud. */
export function RoundButton({
  label,
  icon: Icon,
  look = "paper",
  size = "small",
  className,
  ...button
}: Look & ComponentProps<"button">) {
  return (
    <button type="button" aria-label={label} title={label} className={round(look, size, className)} {...button}>
      <Icon className="size-[1.4rem]" aria-hidden="true" />
    </button>
  );
}

export function RoundLink({ label, icon: Icon, look = "paper", size = "small", to }: Look & { to: string }) {
  return (
    <Link href={to} aria-label={label} title={label} className={round(look, size)}>
      <Icon className="size-[1.4rem]" aria-hidden="true" />
    </Link>
  );
}

/** A whole row that opens something. Phones have no hover, so a press shows too. */
export const row = "rounded-lg text-left -outline-offset-2 hover:bg-raised/40 active:bg-raised";

/** The one thing to do next. */
export const mainButton =
  "flex min-h-15 w-full items-center justify-center rounded-full bg-brand px-6 pt-0.5 text-xl font-semibold text-on-brand transition-transform duration-200 ease-(--ease-settle) active:scale-[0.98] disabled:opacity-50";

/** Something you could do. */
export const quietButton = "flex min-h-11 items-center rounded-full bg-raised px-4 pt-1 pb-0.5 font-medium hover:bg-line active:bg-tear disabled:opacity-50";
