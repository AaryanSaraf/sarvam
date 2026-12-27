import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "wouter";
import { rupees } from "@shared/money";

import { GroupSheet } from "../group/GroupSheet";
import { useHome, useMe } from "../ledger";
import { DropBill } from "../scan/DropBill";
import { useBill } from "../scan/useBill";
import { Balance, BigAmount } from "../ui/Amount";
import { QuietButton, row } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { ExampleBill } from "../ui/ExampleBill";
import { ExpenseLine } from "../ui/ExpenseLine";
import { Face } from "../ui/Face";
import { Khata } from "../ui/Khata";
import { useGo, useTitle } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { FriendSheet } from "./FriendSheet";
import { useAbout } from "./about";

/** What's owed in all. On a phone the friends and groups are here too, and a wide screen has them on its left. */
export function HomePage({ tab }: { tab: "friends" | "groups" }) {
  const isWide = useIsWide();
  const { friends, groups } = useHome();
  const [first, second] = friends.map((friend) => friend.called);
  const isGroups = tab === "groups";
  const balance = (friends[0]?.balance ?? 0) < 0 ? `How much do I owe ${first}?` : `${first ?? "Rahul"} owes me how much?`;
  useTitle(isGroups ? "Groups" : "");
  useAbout({
    known: friends,
    examples: isGroups
      ? [`New group, Diwali, ${first ?? "Rahul"} और ${second ?? "Tara"}`]
      : [`auto के 120, ${first ?? "Rahul"} के साथ`, balance, `New group, Diwali, ${first ?? "Rahul"} और ${second ?? "Tara"}`],
    example: isGroups ? "New group, Goa, Rahul and Tara" : `Auto 120, with ${first ?? "Rahul"}`,
  });

  if (isWide && isGroups) return <Shelf />;
  if (isWide) return <Overview isEmpty={!friends.length && !groups.length} />;
  return <Tabs tab={tab} isEmpty={!friends.length && !groups.length} />;
}

function Overview({ isEmpty }: { isEmpty: boolean }) {
  const { recent } = useHome();
  const bill = useBill();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-8 pt-8 pb-16">
        {isEmpty ? (
          <div className="mb-9 flex flex-wrap items-center gap-x-10 gap-y-6 pt-2">
            <Pitch className="min-w-60 flex-1" />
            <ExampleBill />
          </div>
        ) : (
          <Total />
        )}
        <DropBill bill={bill} className={isEmpty ? "" : "mt-8"}>
          {isEmpty && (
            <QuietButton onClick={bill.trySample} disabled={bill.busy}>
              Try a sample bill
            </QuietButton>
          )}
        </DropBill>
        <Unfinished className="mt-5" />
        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-1.5 text-xl/7 font-semibold">Latest</h2>
            <ul>
              {recent.map((expense) => (
                <li key={expense.split} className="border-b border-line last:border-0">
                  <ExpenseLine expense={expense} showsGroup />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

/** Every group on a wide screen. */
function Shelf() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-8 pt-8 pb-16">
        <h1 className="mb-6 text-[1.75rem]/8.5 font-bold tracking-tight">Groups</h1>
        <Groups />
      </div>
    </div>
  );
}

function Tabs({ tab, isEmpty }: { tab: "friends" | "groups"; isEmpty: boolean }) {
  const go = useGo();
  const me = useMe();
  const { friends } = useHome();
  const [adding, setAdding] = useState(false);
  const add = (
    <QuietButton icon={Plus} onClick={() => setAdding(true)}>
      Add a friend
    </QuietButton>
  );
  return (
    <>
      <header className="flex flex-none items-center gap-2.5 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <Coin className="size-8" />
        <span className="flex-1 pt-0.5 text-[1.3125rem]/7 font-bold tracking-tight">PaiSay</span>
        <Link href="/settings" aria-label="You and settings" className="rounded-full">
          <Face person={me} className="size-11" />
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-2xl flex-col px-5 pb-8">
          {isEmpty ? (
            <Empty>{add}</Empty>
          ) : (
            <>
              {tab === "friends" && <Total />}
              <nav aria-label="What to show" className={`mb-1 flex gap-6 ${tab === "friends" ? "mt-5.5" : "mt-1"}`}>
                <Tab to="/" isHere={tab === "friends"}>
                  Friends
                </Tab>
                <Tab to="/groups" isHere={tab === "groups"}>
                  Groups
                </Tab>
              </nav>
              {tab === "groups" ? (
                <Groups />
              ) : (
                <>
                  <Unfinished className="mt-2.5 mb-1.5" />
                  <ul>
                    {friends.map((friend) => (
                      <li key={friend.id} className="border-b border-line">
                        <Link href={`/friends/${friend.id}`} className={`${row} flex min-h-17.5 items-center gap-3.5 py-2`}>
                          <Face person={friend} className="size-11.5" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[1.1875rem]/6 font-semibold">{friend.name}</span>
                            {friend.about && <span className="block truncate text-[0.9375rem]/5 text-muted">{friend.about}</span>}
                          </span>
                          <Balance paise={friend.balance} words={{ in: "owes you", out: "you owe" }} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4">{add}</p>
                </>
              )}
            </>
          )}
        </div>
      </div>
      {adding && <FriendSheet onSaved={(id) => go(`/friends/${id}`)} onClose={() => setAdding(false)} />}
    </>
  );
}

function Tab({ to, isHere, children }: { to: string; isHere: boolean; children: string }) {
  return (
    <Link href={to} aria-current={isHere ? "page" : undefined} className={`flex h-11 items-center border-b-3 pt-1 text-[1.1875rem] font-semibold ${isHere ? "border-text" : "border-transparent text-muted"}`}>
      {children}
    </Link>
  );
}

function Total() {
  const { to_come, to_give } = useHome();
  const net = to_come - to_give;
  return (
    <div className="pt-1.5">
      <h1 className="text-lg/6 text-muted wide:text-xl/7">{net > 0 ? "You get back" : net < 0 ? "You owe" : "You’re all settled"}</h1>
      <BigAmount paise={Math.abs(net)} />
      {to_come > 0 && to_give > 0 && (
        <p>
          {rupees(to_come)} to come, {rupees(to_give)} to give
        </p>
      )}
    </div>
  );
}

function Unfinished({ className }: { className: string }) {
  const { unfinished } = useHome();
  if (!unfinished) return null;
  return (
    <Link
      href={`/split/${unfinished.split}`}
      state={{ from: location.pathname }}
      className={`flex min-h-16 items-center gap-3 rounded-[1.125rem] bg-sheet px-4 py-2 shadow-button hover:bg-raised ${className}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg/6 font-semibold">{unfinished.what}</span>
        <span className="block text-[0.9375rem]/5 text-muted">Not saved yet. Open it to finish.</span>
      </span>
      <span className="amount text-lg">{rupees(unfinished.amount)}</span>
    </Link>
  );
}

function Groups() {
  const go = useGo();
  const { groups } = useHome();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-4.5 pt-3.5 sm:grid-cols-3 wide:gap-x-7 wide:gap-y-7">
        {groups.map(({ id, name, cover, by, people, balance }) => (
          <li key={id}>
            <Link href={`/groups/${id}`} className="group block rounded-xl">
              <Khata name={name} cover={cover} className="transition-[translate] duration-200 ease-(--ease-settle) group-hover:-translate-y-1" />
              <span className="sr-only">{name}, </span>
              <span className={`amount mt-2 block text-xl/6.5 ${balance > 0 ? "text-money-in" : balance < 0 ? "text-money-owed" : ""}`}>
                {balance ? rupees(Math.abs(balance)) : "All settled"}
              </span>
              <span className="block text-[0.9375rem]/5 text-muted">
                {[`${people} ${people === 1 ? "person" : "people"}`, balance > 0 ? "you get back" : balance < 0 ? "you owe" : "", by && `${by}’s`].filter(Boolean).join(", ")}
              </span>
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex aspect-[165/191] w-full flex-col items-center justify-center gap-2 rounded-[0.875rem] border-2 border-dashed border-tear font-medium hover:bg-raised/60"
          >
            <Plus className="size-7" aria-hidden="true" />
            New group
          </button>
        </li>
      </ul>
      {adding && <GroupSheet onSaved={(id) => go(`/groups/${id}`)} onClose={() => setAdding(false)} />}
    </>
  );
}

function Pitch({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <h1 className="text-[1.6875rem]/8.5 font-bold tracking-tight text-balance wide:text-[2.25rem]/11">Split a bill by saying who had what</h1>
      <p className="mt-1.5 text-pretty text-muted">Scan one, or just say what you spent. Any Indian language works.</p>
    </div>
  );
}

/** The first time on a phone. */
function Empty({ children }: { children: ReactNode }) {
  const bill = useBill();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4 text-center">
      <ExampleBill />
      <Pitch />
      <div className="flex flex-col items-center gap-3">
        <QuietButton onClick={bill.trySample} disabled={bill.busy}>
          Try it on a sample bill
        </QuietButton>
        {children}
      </div>
      {bill.problem && (
        <p role="alert" className="text-money-owed">
          {bill.problem}
        </p>
      )}
      <Unfinished className="w-full text-left" />
    </div>
  );
}
