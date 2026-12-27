import { useState } from "react";
import { View } from "react-native";

import { attempt, ledgerChanged } from "../ledger";
import { changeMe, type Me } from "../server";
import { changeSettings, useSettings } from "../settings";
import { color } from "../tokens";
import { Choice, Field, PickFace } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { Words } from "../ui/Words";

/** The person themself, and how PaiSay behaves. `why` when something else needs this filled in first. */
export function YouSheet({ me, why, onSaved, onClose }: { me: Me; why?: string; onSaved?: () => void; onClose: () => void }) {
  const { muted } = useSettings();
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
        <Field label="Your name" value={name} onChange={setName} maxLength={30} autoCapitalize="words" problem={missing && !name.trim() ? "Enter your name" : undefined} />
        <Field
          label="UPI ID"
          value={upiId}
          onChange={setUpiId}
          maxLength={100}
          keyboard="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="name@bank"
          problem={missing && !upiId.trim() ? "Enter your UPI ID, like name@bank" : undefined}
        />
      </View>
      <Words size={15} line={21} tone={color.muted} style={{ marginTop: 8 }}>
        Friends see your name and UPI ID on the payment links you send.
      </Words>
      <PickFace person={{ id: "me", name: name.trim() || "You", colour: 1 }} face={face} onPick={setFace} />
      <Choice
        style={{ marginTop: 20 }}
        label="PaiSay’s replies"
        options={{ aloud: "Read aloud", shown: "Only show them" }}
        value={muted ? "shown" : "aloud"}
        onChange={(how) => changeSettings({ muted: how === "shown" })}
      />
      <Words size={15} line={21} tone={color.muted} style={{ marginTop: 20 }}>
        There’s no account yet. If you uninstall PaiSay or clear its data, you lose what’s saved here.
      </Words>
    </Sheet>
  );
}
