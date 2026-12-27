import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useRoute } from "wouter";
import { rupees } from "@shared/money";

import { GroupSheet } from "../group/GroupSheet";
import { useHome, useMe } from "../ledger";
import { RoundButton, row } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Face } from "../ui/Face";
import { Khata } from "../ui/Khata";
import { useGo } from "../ui/Page";
import { FriendSheet } from "./FriendSheet";

/** Everyone and every group, always at hand on a wide screen. */
export function Rail() {
  const go = useGo();
  const { friends, groups } = useHome();
  const me = useMe();
  const [open, setOpen] = useState<"friend" | "group">();
  const close = () => setOpen(undefined);
  return (
    <nav aria-label="Friends and groups" className="flex w-64 flex-none flex-col border-r border-line xl:w-72">
      <Link href="/" className="flex h-19 flex-none items-center gap-2.5 px-5 text-[1.3125rem]/7 font-bold tracking-tight -outline-offset-4">
        <Coin className="size-8" />
        <span className="pt-0.5">PaiSay</span>
      </Link>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <Section title="Friends" add="Add a friend" onAdd={() => setOpen("friend")} empty="Say a name and they show up here.">
          {friends.map((friend) => (
            <Entry key={friend.id} to={`/friends/${friend.id}`} name={friend.name} balance={friend.balance}>
              <Face person={friend} className="size-8" />
            </Entry>
          ))}
        </Section>
        <Section title="Groups" add="New group" onAdd={() => setOpen("group")} empty="Say “New group, Goa trip” to make one.">
          {groups.map((group) => (
            <Entry key={group.id} to={`/groups/${group.id}`} name={group.name} balance={group.balance}>
              <Khata cover={group.cover} className="mx-0.5 w-7" />
            </Entry>
          ))}
        </Section>
      </div>
      <div className="flex-none border-t border-line p-2">
        <Entry to="/settings" name={me.name === "You" ? "You and settings" : me.name}>
          <Face person={me} className="size-8" />
        </Entry>
      </div>
      {open === "friend" && <FriendSheet onSaved={(id) => go(`/friends/${id}`)} onClose={close} />}
      {open === "group" && <GroupSheet onSaved={(id) => go(`/groups/${id}`)} onClose={close} />}
    </nav>
  );
}

function Section({ title, add, onAdd, empty, children }: { title: string; add: string; onAdd: () => void; empty: string; children: ReactNode[] }) {
  return (
    <section className="mb-5">
      <div className="flex items-center justify-between pl-3">
        <h2 className="pt-0.5 text-[0.9375rem]/5 font-medium text-muted">{title}</h2>
        <RoundButton label={add} icon={Plus} look="clear" onClick={onAdd} className="text-muted hover:text-text" />
      </div>
      {children.length ? <ul>{children}</ul> : <p className="px-3 text-[0.9375rem]/5 text-muted">{empty}</p>}
    </section>
  );
}

function Entry({ to, name, balance = 0, children }: { to: string; name: string; balance?: number; children: ReactNode }) {
  const [isHere] = useRoute(`${to}/*?`);
  const amount = rupees(Math.abs(balance));
  return (
    <li className="list-none">
      <Link href={to} aria-current={isHere ? "page" : undefined} className={`${row} flex min-h-12 items-center gap-3 px-3 aria-[current=page]:bg-raised`}>
        {children}
        <span className="min-w-0 flex-1 truncate pt-0.5 font-medium">{name}</span>
        {balance !== 0 && (
          <span className={`amount pt-0.5 ${balance > 0 ? "text-money-in" : "text-money-owed"}`}>
            <span className="sr-only">{balance > 0 ? "owes you " : "you owe "}</span>
            {amount}
          </span>
        )}
      </Link>
    </li>
  );
}
