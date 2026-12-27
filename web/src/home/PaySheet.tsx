import { type Due, takeBack, usePayForm } from "@shared/accounts";

import { Field } from "../ui/forms";
import { useNotices } from "../ui/notices";
import { Sheet } from "../ui/Sheet";

/** Someone paid someone back, in cash or any other way. */
export function PaySheet({ due, onClose }: { due: Due; onClose: () => void }) {
  const { toast } = useNotices();
  const form = usePayForm(due, toast);
  return (
    <Sheet title={form.title} save="Mark as paid" onSave={form.save} onClose={onClose}>
      <Field label="Amount" value={form.amount} onChange={form.setAmount} inputMode="decimal" placeholder="₹" autoFocus problem={form.problem} />
      <p className="mt-3 text-muted">This only notes it down. PaiSay doesn’t move any money.</p>
    </Sheet>
  );
}

/** For a payment that's in a list: taps on it ask whether to remove it. */
export function useTakeBack() {
  const { ask, toast } = useNotices();
  return (what: string, batch: string) =>
    ask({
      title: "Remove this payment?",
      text: `“${what}” goes away, and what was owed before comes back.`,
      no: "Keep it",
      yes: "Remove",
      onYes: () => takeBack(batch, toast),
    });
}
