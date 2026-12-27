import { useState } from "react";
import { Alert } from "react-native";

import { attempt, ledgerChanged } from "../ledger";
import { forField, toPaise } from "../money";
import { pay, undoPay } from "../server";
import { color } from "../tokens";
import { Field, NEEDS_AMOUNT } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { Words } from "../ui/Words";

export type Due = { by: { id: string; name: string }; to: { id: string; name: string }; amount: number; group?: string };

/** Someone paid someone back, in cash or any other way. */
export function PaySheet({ due: { by, to, amount: owed, group }, onClose }: { due: Due; onClose: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(forField(owed));
  const [checked, setChecked] = useState(false);
  const paise = toPaise(amount);

  function save() {
    setChecked(true);
    if (!paise) return;
    return attempt(async () => {
      const { batch } = await pay(by.id, to.id, paise, group);
      ledgerChanged();
      toast({
        text: "Marked as paid",
        async undo() {
          const problem = await attempt(() => undoPay(batch));
          ledgerChanged();
          toast({ text: problem || "That’s undone" });
        },
      });
    });
  }
  return (
    <Sheet title={`${by.id === "me" ? "You" : by.name} paid ${to.id === "me" ? "you" : to.name}`} save="Mark as paid" onSave={save} onClose={onClose}>
      <Field label="Amount" value={amount} onChange={setAmount} keyboard="decimal-pad" placeholder="₹" problem={checked && !paise ? NEEDS_AMOUNT : undefined} />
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
      async onPress() {
        const problem = await attempt(() => undoPay(batch));
        ledgerChanged();
        toast({ text: problem || "Payment removed" });
      },
    },
  ]);
}
