import { ChevronLeft } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "wouter";
import { onDay } from "@shared/days";
import { rupees } from "@shared/money";
import { getGroup, type GroupPage as Group } from "@shared/server";

import { useAbout } from "../home/about";
import { useTakeBack } from "../home/PaySheet";
import { useLoaded, useMe } from "../ledger";
import { BigAmount } from "../ui/Amount";
import { row } from "../ui/buttons";
import { ExpenseLine } from "../ui/ExpenseLine";
import { Faces } from "../ui/Face";
import { Header, Opening, useGo, useTitle } from "../ui/Page";
import { Tile } from "../ui/Tile";
import { GroupSheet } from "./GroupSheet";

/** One group: what comes back from it, and what was spent. */
export function GroupPage({ id }: { id: string }) {
  const go = useGo();
  const { value: group, problem, missing, reload } = useLoaded(id, () => getGroup(id));
  const [editing, setEditing] = useState(false);
  useTitle(group?.name ?? "");

  const [member] = group?.members ?? [];
  const who = member?.called ?? "Rahul";
  useAbout({
    group: id,
    known: group?.members ?? [],
    examples: group ? [`dinner के 1,200, मैंने दिए`, `${who} का कितना बाकी है?`, `Petrol 900, ${who} paid`] : [],
    example: "Petrol 900, I paid",
    // What's said would have to go in the group, and only its owner can add to it
    isQuiet: !!group?.by,
  });

  if (!group)
    return (
      <>
        <Header back={{ to: "/groups" }} isHere />
        <Opening problem={missing ? "This group isn’t here any more." : problem} onRetry={missing ? undefined : reload} />
      </>
    );
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Cover group={group} onEdit={group.by ? undefined : () => setEditing(true)} />
        <div className="mx-auto max-w-2xl px-5 pt-2 pb-16 wide:px-8">
          {group.by && (
            <p className="pt-3 text-[0.9375rem]/5.5 text-muted">
              This is {group.by}’s group, so only {group.by} can add to it. You see what you’re part of.
            </p>
          )}
          <Spent group={group} />
        </div>
      </div>
      {editing && <GroupSheet group={group} onRemoved={() => go("/groups", { replace: true })} onClose={() => setEditing(false)} />}
    </>
  );
}

/** The front of the khata. */
function Cover({ group, onEdit }: { group: Group; onEdit?: () => void }) {
  const { name, cover, members, balance, transfers, id } = group;
  const people = [useMe(), ...members];
  const [cloth, spine, stitch] = ["", "-spine", "-stitch"].map((part) => `var(--khata-${cover}${part})`);
  const faces = (
    <>
      <Faces people={people} className="size-8.5" ring="ring-(--cloth)" />
      <span className="sr-only">{people.length} people</span>
    </>
  );
  return (
    <div className="text-on-khata [--focus:var(--on-khata)]" style={{ background: cloth, "--cloth": cloth } as React.CSSProperties}>
      <div className="mx-auto max-w-2xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 wide:px-5 wide:pt-5 wide:pb-5">
        <div className="relative px-5 pt-3 pb-5">
          <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
            <rect x="1" y="1" rx="28" fill="none" stroke={stitch} strokeWidth="2" strokeDasharray="8 7" style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)" }} />
          </svg>
          <div className="relative flex min-h-11 items-center justify-between">
            <Link href="/groups" aria-label="Back" title="Back" className="-ml-1.5 flex size-11 items-center justify-center rounded-full wide:invisible" style={{ background: spine }}>
              <ChevronLeft className="size-[1.4rem]" aria-hidden="true" />
            </Link>
            {onEdit ? (
              <button type="button" onClick={onEdit} title="Change the group" className="flex min-h-11 items-center rounded-full hover:brightness-110">
                {faces}
                <span className="sr-only">. Change the group</span>
              </button>
            ) : (
              faces
            )}
          </div>
          <h1 className="relative mt-2 text-[1.4375rem]/7 font-semibold break-words">{name}</h1>
          <BigAmount paise={Math.abs(balance)} className="relative" />
          <div className="relative mt-1.5 flex min-h-11 items-center gap-3">
            <p className="flex-1">{balance > 0 ? "to come back to you" : balance < 0 ? "for you to give" : transfers.length ? "You’re settled here" : "All settled"}</p>
            {transfers.length > 0 && (
              <Link href={`/groups/${id}/settle`} className="flex min-h-11 items-center rounded-full bg-khata-label px-5 pt-0.5 font-semibold text-khata-ink hover:brightness-95">
                Settle up
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Spent({ group }: { group: Group }) {
  const takeBack = useTakeBack();
  const name = (id: string) => group.members.find((one) => one.id === id)?.name ?? "Someone";
  const lines: { key: string; day: string; line: ReactNode }[] = [
    ...group.expenses.map((expense) => ({ key: expense.split, day: expense.day, line: <ExpenseLine expense={expense} /> })),
    ...group.payments.map(({ batch, day, by, to, amount }, i) => {
      const what = `${by === "me" ? "You" : name(by)} paid ${to === "me" ? "you" : name(to)}`;
      const line = (
        <button type="button" onClick={() => takeBack(what, batch)} className={`${row} -mx-2 flex min-h-15.5 w-[calc(100%+1rem)] items-center gap-3 px-2 py-1.5`}>
          <Tile isPayment />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg/6 font-semibold">{what}</span>
            <span className="block text-[0.9375rem]/5 text-muted">{onDay(day)}</span>
          </span>
          <span className="amount text-[1.1875rem]">{rupees(amount)}</span>
        </button>
      );
      return { key: `${batch}${i}`, day, line };
    }),
  ].sort((a, b) => b.day.localeCompare(a.day));

  if (!lines.length)
    return (
      <p className="mx-auto mt-10 max-w-88 text-center text-balance text-muted">
        {group.by ? "Nothing with you in it yet." : "Nothing spent here yet. Scan a bill or say what you spent, and it goes in this group."}
      </p>
    );
  return (
    <ul>
      {lines.map(({ key, line }) => (
        <li key={key} className="border-b border-line last:border-0">
          {line}
        </li>
      ))}
    </ul>
  );
}
