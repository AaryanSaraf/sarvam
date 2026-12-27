import { Check, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ledgerChanged } from "@shared/ledger";
import { attempt, changeMe, getInvite, type Invite, takeName } from "@shared/server";

import { useHome, useLoaded } from "../ledger";
import { changeSettings } from "../settings";
import { mainButton } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Field, pill } from "../ui/forms";
import { useNotices } from "../ui/notices";
import { Header, Opening, useGo, useTitle } from "../ui/Page";

/** An invite someone sent. Saying which name is them is what connects the two. */
export function JoinPage({ token }: { token: string }) {
  const { value: invite, problem, missing, reload } = useLoaded(token, () => getInvite(token));
  useTitle("Invite");
  return (
    <main className="mx-auto flex h-full w-full max-w-xl flex-col">
      <Header back={{ to: "/" }} label="Close" icon={X} className="" />
      {invite ? <Names token={token} invite={invite} /> : <Opening problem={problem} onRetry={missing ? undefined : reload} />}
    </main>
  );
}

function Names({ token, invite: { by, face, group, names, could_be } }: { token: string; invite: Invite }) {
  const go = useGo();
  const { toast } = useNotices();
  const { me: account } = useHome();
  const [chosen, setChosen] = useState<string>();
  const [maker, setMaker] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const free = names.filter((one) => !one.taken);
  const me = chosen ?? (names.length === 1 ? free[0]?.id : undefined);
  const isNameless = !account.name;

  async function connect(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    if (!me || (isNameless && !name.trim()) || busy) return;
    setBusy(true);
    const wrong = await attempt(async () => {
      if (isNameless) await changeMe({ ...account, name: name.trim() });
      const { friend, group } = await takeName(token, me, maker);
      changeSettings({ welcomed: true });
      toast({ text: `You and ${by} are connected` });
      go(group ? `/groups/${group}` : `/friends/${friend}`, { replace: true });
    });
    setBusy(false);
    setProblem(wrong);
    ledgerChanged();
  }

  const question = "mb-2 font-semibold";
  return (
    <form onSubmit={connect} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 wide:flex-initial">
        <Face person={{ id: "by", name: by, face, colour: 2 }} className="size-16" />
        <h2 className="mt-4 text-[1.6875rem]/8.5 font-bold tracking-tight text-balance">{group ? `${by} added you to ${group}` : `${by} splits expenses with you`}</h2>
        <p className="mt-1.5 text-muted">You’ll both see every expense you share, the older ones too.</p>

        {free.length === 0 ? (
          <p className="mt-6">Every name on this invite is taken. Ask {by} for a new one.</p>
        ) : (
          <div className="mt-7 space-y-7">
            <fieldset>
              <legend className={question}>{names.length > 1 ? "Which one is you?" : `${by} calls you`}</legend>
              {names.map((one) => (
                <label
                  key={one.id}
                  className={`flex min-h-16 items-center gap-3.5 border-b border-line last:border-0 has-focus-visible:outline-3 has-focus-visible:outline-focus ${one.taken ? "opacity-55" : "cursor-pointer hover:bg-raised/60"}`}
                >
                  <input type="radio" name="me" checked={me === one.id} disabled={one.taken} onChange={() => setChosen(one.id)} className="sr-only" />
                  <Face person={one} className="size-11" />
                  <span className="min-w-0 flex-1 truncate text-[1.1875rem]/6 font-semibold">{one.name}</span>
                  {one.taken ? <span className="text-muted">Taken</span> : me === one.id && <Check className="mr-1 size-6" aria-hidden="true" />}
                </label>
              ))}
              {checked && !me && (
                <p role="alert" className="mt-2 text-money-owed">
                  Pick your name
                </p>
              )}
            </fieldset>
            {could_be.length > 0 && (
              <fieldset>
                <legend className={question}>Is {by} in your friends already?</legend>
                <div className="flex flex-wrap gap-2">
                  {[...could_be, null].map((one) => (
                    <label key={one?.id} className={pill}>
                      <input type="radio" name="maker" checked={maker === (one?.id ?? null)} onChange={() => setMaker(one?.id ?? null)} className="sr-only" />
                      {one ? `Yes, ${one.name}` : "No"}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {isNameless && (
              <Field
                label="Your username"
                value={name}
                onChange={setName}
                maxLength={30}
                autoCapitalize="words"
                problem={checked && !name.trim() ? `Enter a username, so ${by} knows it’s you` : undefined}
              />
            )}
          </div>
        )}
      </div>
      {free.length > 0 && (
        <div className="flex-none px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {problem && (
            <p role="alert" className="mb-3 text-money-owed">
              {problem}
            </p>
          )}
          <button type="submit" disabled={busy} className={mainButton}>
            That’s me
          </button>
        </div>
      )}
    </form>
  );
}
