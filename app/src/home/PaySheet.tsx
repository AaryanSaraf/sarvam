import { Alert } from "react-native";
import { type Due, takeBack, usePayForm } from "@shared/accounts";

import { color } from "../tokens";
import { Field } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { Words } from "../ui/Words";

/** Someone paid someone back, in cash or any other way. */
export function PaySheet({ due, onClose }: { due: Due; onClose: () => void }) {
  const toast = useToast();
  const form = usePayForm(due, toast);
  return (
    <Sheet title={form.title} save="Mark as paid" onSave={form.save} onClose={onClose}>
      <Field label="Amount" value={form.amount} onChange={form.setAmount} keyboard="decimal-pad" placeholder="₹" problem={form.problem} />
      <Words tone={color.muted} style={{ marginTop: 12 }}>
        This only notes it down. PaiSay doesn’t move any money.
      </Words>
    </Sheet>
  );
}

export function askToTakeBack(what: string, batch: string, toast: ReturnType<typeof useToast>) {
  Alert.alert("Remove this payment?", `“${what}” goes away, and what was owed before comes back.`, [
    { text: "Keep it", style: "cancel" },
    {
      text: "Remove",
      style: "destructive",
      onPress: () => takeBack(batch, toast),
    },
  ]);
}
