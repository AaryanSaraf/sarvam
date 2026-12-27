import { ArrowLeftRight, Bike, Car, Fuel, House, IndianRupee, type LucideIcon, ReceiptText, ShoppingBag, ShoppingBasket, Ticket, Utensils } from "lucide-react";
import type { Category } from "@shared/server";

const looks: Record<Category, { icon: LucideIcon; tint: string }> = {
  food: { icon: Utensils, tint: "food" },
  groceries: { icon: ShoppingBasket, tint: "green" },
  travel: { icon: Car, tint: "travel" },
  bike: { icon: Bike, tint: "travel" },
  stay: { icon: House, tint: "stay" },
  fuel: { icon: Fuel, tint: "green" },
  bills: { icon: ReceiptText, tint: "bills" },
  shopping: { icon: ShoppingBag, tint: "pink" },
  fun: { icon: Ticket, tint: "pink" },
  other: { icon: IndianRupee, tint: "other" },
};

/** What the money went on, or that somebody paid somebody back. */
export function Tile({ category, isPayment, className = "size-10" }: { category?: Category | null; isPayment?: boolean; className?: string }) {
  const { icon, tint } = looks[(!isPayment && category) || "other"];
  const Icon = isPayment ? ArrowLeftRight : icon;
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-[32%] ${className}`}
      style={{ background: `var(--tint-${tint})`, color: `var(--tint-${tint}-icon)` }}
      aria-hidden="true"
    >
      <Icon className="size-[53%]" />
    </span>
  );
}
