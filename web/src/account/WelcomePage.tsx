import { type FormEvent, useState } from "react";
import { ledgerChanged } from "@shared/ledger";
import { attempt, changeMe } from "@shared/server";

import { useHome } from "../ledger";
import { useBill } from "../scan/useBill";
import { changeSettings } from "../settings";
import { mainButton, QuietButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Field } from "../ui/forms";
import { useTitle } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { Demo } from "./Demo";
import { UpiField } from "./UpiField";

const skip = () => changeSettings({ welcomed: true });

/** The first visit. Skipping leaves a ledger that's only in this browser.
 *
 * "Continue with Google" goes above the username, once there's a Google Cloud login: see progress.md. */
export function WelcomePage() {
  const isWide = useIsWide();
  useTitle("");
  if (!isWide)
    return (
      <main className="mx-auto flex h-full w-full max-w-xl flex-col overflow-y-auto px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Coin className="size-13" />
        <NameForm className="mt-5.5 flex-1" />
      </main>
    );
  return (
    <main className="grid h-full w-full grid-cols-[minmax(27rem,42%)_minmax(0,1fr)]">
      <div className="flex flex-col overflow-y-auto px-10 py-7 xl:px-20">
        <p className="flex items-center gap-2.5 text-[1.3125rem]/7 font-bold tracking-tight">
          <Coin className="size-8" />
          <span className="pt-0.5">PaiSay</span>
        </p>
        <NameForm className="my-auto max-w-md py-8" />
      </div>
      <Demo />
    </main>
  );
}

function NameForm({ className = "" }: { className?: string }) {
  const { me } = useHome();
  const isWide = useIsWide();
  const sample = useBill();
  const [name, setName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    if (!name.trim() || busy) return;
    setBusy(true);
    const wrong = await attempt(() => changeMe({ name: name.trim(), face: me.face, upi_id: upiId.trim() || null }));
    setBusy(false);
    setProblem(wrong);
    if (wrong) return;
    ledgerChanged();
    skip();
  }

  return (
    <form onSubmit={save} noValidate className={`flex flex-col ${className}`}>
      <h2 className="text-[1.875rem]/9.5 font-bold tracking-tight text-balance">What should friends call you?</h2>
      <p className="mt-1.5 mb-6.5 text-muted">They see it on the expenses you share.</p>
      <div className="space-y-4.5">
        <Field
          label="Username"
          value={name}
          onChange={setName}
          maxLength={30}
          autoCapitalize="words"
          problem={checked && !name.trim() ? "Enter a username, or skip this for now" : undefined}
        />
        <UpiField label="UPI ID (optional)" value={upiId} onChange={setUpiId} />
      </div>
      <p role={problem ? "alert" : undefined} className={`mt-2 text-[0.9375rem]/5.5 ${problem ? "text-money-owed" : "text-muted"}`}>
        {problem || "For friends to pay you back."}
      </p>
      <div className="min-h-8 flex-1 wide:flex-none" />
      <button type="submit" disabled={busy} className={mainButton}>
        Continue
      </button>
      <div className="mt-2.5 flex flex-wrap justify-center gap-2">
        {isWide && (
          <QuietButton onClick={sample.trySample} disabled={sample.busy}>
            Try a sample bill
          </QuietButton>
        )}
        <QuietButton onClick={skip}>Skip for now</QuietButton>
      </div>
      {sample.problem && (
        <p role="alert" className="mt-3 text-center text-money-owed">
          {sample.problem}
        </p>
      )}
    </form>
  );
}
