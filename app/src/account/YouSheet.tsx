import { View } from "react-native";
import { useYouForm } from "@shared/accounts";

import { UpiField } from "./UpiField";
import type { Me } from "../server";
import { color } from "../tokens";
import { Field, PickFace } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { Words } from "../ui/Words";

/** What friends see of the person themself. `why` when something else needs this filled in first. */
export function YouSheet({ me, why, onSaved, onClose }: { me: Me; why?: string; onSaved?: () => void; onClose: () => void }) {
  const form = useYouForm(me, !!why, onSaved);
  return (
    <Sheet title="You" onSave={form.save} onClose={onClose}>
      {why && <Words style={{ marginBottom: 18 }}>{why}</Words>}
      <View style={{ gap: 18 }}>
        <Field label="Username" value={form.name} onChange={form.setName} maxLength={30} autoCapitalize="words" problem={form.problems.name} />
        <UpiField value={form.upiId} onChange={form.setUpiId} problem={form.problems.upiId} />
      </View>
      <Words size={15} line={21} tone={color.muted} style={{ marginTop: 8 }}>
        Connected friends see your username on what you share. Your UPI ID is on the payment links you send.
      </Words>
      <PickFace person={form.looks} face={form.face} onPick={form.setFace} />
    </Sheet>
  );
}
