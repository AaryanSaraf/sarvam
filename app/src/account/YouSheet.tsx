import { useState } from "react";
import { View } from "react-native";

import { UpiField } from "./UpiField";
import { attempt, ledgerChanged } from "../ledger";
import { changeMe, type Me } from "../server";
import { color } from "../tokens";
import { Field, PickFace } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { Words } from "../ui/Words";

/** What friends see of the person themself. `why` when something else needs this filled in first. */
export function YouSheet({ me, why, onSaved, onClose }: { me: Me; why?: string; onSaved?: () => void; onClose: () => void }) {
  const [name, setName] = useState(me.name ?? "");
  const [face, setFace] = useState(me.face);
  const [upiId, setUpiId] = useState(me.upi_id ?? "");
  const [checked, setChecked] = useState(false);
  const missing = checked && !!why;

  function save() {
    setChecked(true);
    if (why && (!name.trim() || !upiId.trim())) return;
    return attempt(async () => {
      await changeMe({ name: name.trim() || null, face, upi_id: upiId.trim() || null });
      ledgerChanged();
      onSaved?.();
    });
  }

  return (
    <Sheet title="You" onSave={save} onClose={onClose}>
      {why && <Words style={{ marginBottom: 18 }}>{why}</Words>}
      <View style={{ gap: 18 }}>
        <Field label="Username" value={name} onChange={setName} maxLength={30} autoCapitalize="words" problem={missing && !name.trim() ? "Enter a username" : undefined} />
        <UpiField value={upiId} onChange={setUpiId} problem={missing && !upiId.trim() ? "Enter your UPI ID, like name@bank" : undefined} />
      </View>
      <Words size={15} line={21} tone={color.muted} style={{ marginTop: 8 }}>
        Connected friends see your username on what you share. Your UPI ID is on the payment links you send.
      </Words>
      <PickFace person={{ id: "me", name: name.trim() || "You", colour: 1 }} face={face} onPick={setFace} />
    </Sheet>
  );
}
