import { useState } from "react";
import type { Due } from "@shared/accounts";
import { rupees } from "@shared/money";
import { getGroup, type Transfer } from "@shared/server";

import { useAbout, useRemind } from "../home/about";
import { PaySheet } from "../home/PaySheet";
import { useLoaded, useMe } from "../ledger";
import { QuietButton } from "../ui/buttons";
import { Face, type Someone } from "../ui/Face";
import { Header, Opening, useTitle } from "../ui/Page";

type Who = (id: string) => Someone;

/** The few payments that leave nobody in a group owing anything. */
export function SettlePage({ id }: { id: string }) {
  const { value: group, problem, missing, reload } = useLoaded(id, () => getGroup(id));
  const me = useMe();
  const remind = useRemind();
  const [due, setDue] = useState<Due>();
  useTitle(group ? `Settle ${group.name}` : "");

  const { transfers = [], members = [] } = group ?? {};
  const payer = members.find((one) => transfers.some(({ by }) => by === one.id));
  useAbout({
    group: group?.by ? undefined : id,
    known: members,
    examples: payer ? [`${payer.called} ने पूरे पैसे दे दिए`, `${payer.called} paid me 500`] : [],
    example: `${payer?.called ?? "Rahul"} paid everything back`,
  });

  const back = { to: `/groups/${id}` };
  if (!group)
    return (
      <>
        <Header back={back} />
        <Opening problem={missing ? "This group isn’t here any more." : problem} onRetry={missing ? undefined : reload} />
      </>
    );
  const who: Who = (one) => (one === "me" ? { ...me, name: "You" } : (members.find(({ id }) => id === one) ?? { id: one, name: "Someone" }));
  const count = transfers.length;
  return (
    <>
      <Header title={`Settle ${group.name}`} back={back} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-5 pb-16 wide:px-8">
          <h2 className="mt-0.5 mb-4 text-[1.6875rem]/8 font-bold tracking-tight text-balance">
            {count ? `${count} ${count === 1 ? "payment clears" : "payments clear"} everything` : "Everyone’s settled"}
          </h2>
          <Diagram transfers={transfers} who={who} />
          <ul>
            {transfers.map(({ by, to, amount }) => {
              const [from, towards] = [who(by), who(to)];
              return (
                <li key={`${by}${to}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-3 last:border-0">
                  <Face person={from} className="size-10" />
                  <p className="min-w-32 flex-1">
                    <span className="amount block text-lg/6">{rupees(amount)}</span>
                    <span className="block text-[0.9375rem]/5 break-words text-muted">
                      {from.name} {by === "me" ? "pay" : "pays"} {to === "me" ? "you" : towards.name}
                    </span>
                  </p>
                  {/* Under the name on a phone */}
                  <div className="flex gap-2 max-sm:w-full max-sm:pl-13">
                    <QuietButton onClick={() => setDue({ by: from, to: towards, amount, group: id })}>Mark as paid</QuietButton>
                    {to === "me" && <QuietButton onClick={() => remind(by, id)}>Send UPI link</QuietButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {due && <PaySheet due={due} onClose={() => setDue(undefined)} />}
    </>
  );
}

// Measured on the design canvas, 350 wide
const arrows = [
  { line: "M56 176C56 110 92 62 128 46", head: "M142 40l-22-3 9 21z", pill: [71, 98], face: 56 },
  { line: "M175 172V96", head: "M175 78l-10 18h20z", pill: [175, 118], face: 175 },
  { line: "M294 176C294 110 258 62 222 46", head: "M208 40l20-1-8 18z", pill: [279, 98], face: 294 },
] as const;
const places = { 1: [1], 2: [0, 2], 3: [0, 1, 2] } as const;

/** Who pays whom, when everyone pays the same person. Thicker for more money. The list under it says the same. */
function Diagram({ transfers, who }: { transfers: Transfer[]; who: Who }) {
  const [first] = transfers;
  const spots = places[transfers.length as 1 | 2 | 3];
  if (!first || !spots || transfers.some(({ to }) => to !== first.to)) return null;

  const most = Math.max(...transfers.map(({ amount }) => amount));
  const drawn = transfers.map((transfer, i) => ({ ...transfer, ...arrows[spots[i] ?? 1] }));
  return (
    <div aria-hidden="true" className="relative mx-auto mb-3 h-65.5 w-87.5 max-w-full origin-top">
      <svg viewBox="0 0 350 262" className={`absolute inset-0 size-full ${first.to === "me" ? "text-money-in" : "text-text"}`}>
        {drawn.map(({ by, amount, line, head }) => (
          <g key={by}>
            <path d={line} fill="none" stroke="currentColor" strokeWidth={3 + (6 * amount) / most} strokeLinecap="round" />
            <path d={head} fill="currentColor" />
          </g>
        ))}
      </svg>
      <Face person={who(first.to)} className="absolute left-1/2 size-17.5 -translate-x-1/2" />
      {drawn.map(({ by, amount, pill: [across, down], face }) => (
        <div key={by}>
          <div className="absolute top-43 flex w-25 -translate-x-1/2 flex-col items-center" style={{ left: `${face / 3.5}%` }}>
            <Face person={who(by)} className="size-15.5" />
            <span className="mt-1 max-w-full truncate text-[1.0625rem]/5.5 font-semibold">{who(by).name}</span>
          </div>
          <span
            className="amount absolute flex h-8.5 -translate-x-1/2 items-center rounded-full border border-line bg-sheet px-3 pt-0.5 text-lg"
            style={{ left: `${across / 3.5}%`, top: down }}
          >
            {rupees(amount)}
          </span>
        </div>
      ))}
    </div>
  );
}
