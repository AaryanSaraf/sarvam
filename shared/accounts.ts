import { useState } from "react";

import { NEEDS_AMOUNT } from "./edits.ts";
import { ledgerChanged } from "./ledger.ts";
import { forField, toPaise } from "./money.ts";
import { addFriend, attempt, changeFriend, changeMe, disconnect, type Friend, type Me, pay, undoPay } from "./server.ts";

/* Forms about people and what they paid. `save` gives nothing back while something still has to be filled in,
 * and otherwise resolves to what went wrong, or "". */

type Toast = (toast: { text: string; undo?: () => void }) => void;
export type Due = { by: { id: string; name: string }; to: { id: string; name: string }; amount: number; group?: string };

/** Does it, has every number fetched again, and says how it went. Whether it worked. */
async function tell(toast: Toast, done: string, action: () => Promise<unknown>): Promise<boolean> {
  const problem = await attempt(action);
  ledgerChanged();
  toast({ text: problem || done });
  return !problem;
}

export const takeBack = (batch: string, toast: Toast) => tell(toast, "Payment removed", () => undoPay(batch));
export const leaveFriend = (friend: Friend, toast: Toast) => tell(toast, "You’re not connected any more", () => disconnect(friend.id));

/** A friend's name and picture. Without a friend, a new one. */
export function useFriendForm(friend: Friend | undefined, onSaved: ((id: string) => void) | undefined) {
  const [name, setName] = useState(friend?.called ?? "");
  const [face, setFace] = useState(friend?.face ?? null);
  const [checked, setChecked] = useState(false);
  return {
    name,
    setName,
    face,
    setFace,
    looks: { id: "new", colour: 2, ...friend, name: name.trim() || "?" },
    problem: checked && !name.trim() ? "Enter a name" : undefined,
    save() {
      setChecked(true);
      if (!name.trim()) return;
      return attempt(async () => {
        const saved = await (friend ? changeFriend(friend.id, name.trim(), face) : addFriend(name.trim(), face));
        ledgerChanged();
        onSaved?.(saved.id);
      });
    },
  };
}

/** Someone paid someone back, in cash or any other way. */
export function usePayForm({ by, to, amount: owed, group }: Due, toast: Toast) {
  const [amount, setAmount] = useState(forField(owed));
  const [checked, setChecked] = useState(false);
  const paise = toPaise(amount);
  return {
    title: `${by.id === "me" ? "You" : by.name} paid ${to.id === "me" ? "you" : to.name}`,
    amount,
    setAmount,
    problem: checked && !paise ? NEEDS_AMOUNT : undefined,
    save() {
      setChecked(true);
      if (!paise) return;
      return attempt(async () => {
        const { batch } = await pay(by.id, to.id, paise, group);
        ledgerChanged();
        toast({ text: "Marked as paid", undo: () => tell(toast, "That’s undone", () => undoPay(batch)) });
      });
    },
  };
}

/** What friends see of the person themself. `isNeeded` when something else can't go on without all of it. */
export function useYouForm(me: Me, isNeeded: boolean, onSaved: (() => void) | undefined) {
  const [name, setName] = useState(me.name ?? "");
  const [face, setFace] = useState(me.face);
  const [upiId, setUpiId] = useState(me.upi_id ?? "");
  const [checked, setChecked] = useState(false);
  const missing = { name: isNeeded && !name.trim(), upiId: isNeeded && !upiId.trim() };
  return {
    name,
    setName,
    face,
    setFace,
    upiId,
    setUpiId,
    looks: { id: "me", name: name.trim() || "You" },
    problems: {
      name: checked && missing.name ? "Enter a username" : undefined,
      upiId: checked && missing.upiId ? "Enter your UPI ID, like name@bank" : undefined,
    },
    save() {
      setChecked(true);
      if (missing.name || missing.upiId) return;
      return attempt(async () => {
        await changeMe({ name: name.trim() || null, face, upi_id: upiId.trim() || null });
        ledgerChanged();
        onSaved?.();
      });
    },
  };
}
