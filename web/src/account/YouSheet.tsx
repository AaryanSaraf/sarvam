import { useYouForm } from "@shared/accounts";

import { useHome } from "../ledger";
import { Field, PickFace } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { UpiField } from "./UpiField";

/** What friends see of the person themself. `why` when something else needs this filled in first. */
export function YouSheet({ why, onSaved, onClose }: { why?: string; onSaved?: () => void; onClose: () => void }) {
  const { me } = useHome();
  const form = useYouForm(me, !!why, onSaved);
  return (
    <Sheet title="You" onSave={form.save} onClose={onClose}>
      {why && <p className="mb-4.5">{why}</p>}
      <div className="space-y-4.5">
        <Field label="Username" value={form.name} onChange={form.setName} maxLength={30} autoCapitalize="words" problem={form.problems.name} />
        <UpiField value={form.upiId} onChange={form.setUpiId} problem={form.problems.upiId} />
      </div>
      <p className="mt-2 text-[0.9375rem]/5.5 text-muted">Connected friends see your username on what you share. Your UPI ID is on the payment links you send.</p>
      <PickFace person={form.looks} face={form.face} onPick={form.setFace} />
    </Sheet>
  );
}
