import {
  Banknote,
  Car,
  Clapperboard,
  HeartPulse,
  type LucideIcon,
  ReceiptText,
  Shapes,
  ShoppingBag,
  ShoppingBasket,
  Utensils,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";

export function Section({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <Link
          href={to}
          aria-label={`See all ${title.toLowerCase()}`}
          className="-mr-2 flex h-11 items-center rounded-full px-2 text-muted hover:text-text"
        >
          See all
        </Link>
      </div>
      {children}
    </section>
  );
}

/** One line of a list: a picture, a name with detail under it, and something at the end. */
export function Row({
  start,
  name,
  detail,
  end,
  to,
}: {
  start: ReactNode;
  name: string;
  detail?: string;
  end: ReactNode;
  /** Makes the whole line a link. */
  to?: string;
}) {
  return (
    <li className="group relative flex items-center gap-4">
      {start}
      <div className="flex min-h-16 min-w-0 flex-1 items-center gap-4 border-b border-line py-2 group-last:border-0">
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg/6 font-medium">
            {to ? (
              <Link href={to} className="after:absolute after:inset-0 after:rounded-xl hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          {detail && <p className="text-sm/5 text-muted">{detail}</p>}
        </div>
        <div className="shrink-0 text-right text-lg/6 font-medium">{end}</div>
      </div>
    </li>
  );
}

export function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-raised">
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

const icons: Record<string, LucideIcon> = {
  Bills: ReceiptText,
  Food: Utensils,
  Fun: Clapperboard,
  Groceries: ShoppingBasket,
  Health: HeartPulse,
  Salary: Banknote,
  Shopping: ShoppingBag,
  Transport: Car,
};

export function categoryIcon(category: string): LucideIcon {
  return icons[category] ?? Shapes;
}

/** Initials of two people from a group, in the same space as an IconTile. */
export function Faces({ people }: { people: string[] }) {
  return (
    <span className="relative size-11 shrink-0 text-sm font-medium" aria-hidden="true">
      {people.slice(0, 2).map((name, i) => (
        <span
          key={name}
          className={`absolute flex size-7 items-center justify-center rounded-full bg-raised ${
            i === 0 ? "top-0 left-0" : "right-0 bottom-0 ring-2 ring-background"
          }`}
        >
          {[...name][0]}
        </span>
      ))}
    </span>
  );
}
