import { X } from "lucide-react";
import { afterPaying } from "@shared/edits";
import type { Friend, HomeReply } from "@shared/server";

import { useMe } from "../ledger";
import { BigAmount } from "../ui/Amount";
import { RoundButton } from "../ui/buttons";
import { Face, type Someone } from "../ui/Face";
import { Khata } from "../ui/Khata";
import { AnswerView } from "./AnswerView";

/** What the microphone brought back, over the page they asked from. */
export function Card({ reply, known, onClose }: { reply: HomeReply; known: Someone[]; onClose: () => void }) {
  const { answer, payback, group, heard } = reply;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-2xl flex-none items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 wide:px-8 wide:pt-7">
        <RoundButton label="Close" icon={X} onClick={onClose} />
        <p className="line-clamp-2 min-w-0 flex-1 text-muted">{heard && `“${heard}”`}</p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl animate-rise px-5 pt-1 pb-16 wide:px-8">
          {answer && <AnswerView answer={answer} known={known} />}
          {payback && <Payback payback={payback} />}
          {group && <NewGroup group={group} />}
        </div>
      </div>
    </div>
  );
}

function Payback({ payback: { by, to, amount, left, group } }: { payback: NonNullable<HomeReply["payback"]> }) {
  const me = useMe();
  const whoever = (friend: Friend | null): Someone => friend ?? me;
  return (
    <div className="max-w-md rounded-[1.625rem] bg-sheet p-5 shadow-paper">
      <div className="flex items-center gap-3">
        <span className="flex">
          <Face person={whoever(by)} className="size-12 rounded-full ring-2 ring-sheet" />
          <Face person={whoever(to)} className="-ml-3 size-12 rounded-full ring-2 ring-sheet" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl/6 font-semibold break-words">{`${by?.name ?? "You"} paid ${to?.name ?? "you"}`}</h2>
          {group && <p className="text-[0.9375rem]/5 text-muted">{group.name}</p>}
        </div>
      </div>
      <BigAmount paise={amount} size="large" className="mt-3.5 mb-1.5" />
      <p className="text-muted">{afterPaying(left)}</p>
    </div>
  );
}

function NewGroup({ group: { name, cover, people } }: { group: NonNullable<HomeReply["group"]> }) {
  return (
    <div className="mx-auto max-w-md pt-2">
      <h2 className="sr-only">New group, {name}</h2>
      <Khata name={name} cover={cover} className="mx-auto w-37.5" />
      <ul className="mt-6 rounded-[1.625rem] bg-sheet px-5 py-1 shadow-paper">
        {people.map((person) => (
          <li key={person.name} className="flex min-h-14.5 items-center gap-3 border-b border-dashed border-tear last:border-0">
            <Face person={person.friend ?? { id: person.name, name: person.name, colour: person.colour }} className="size-9.5" />
            <span className="min-w-0 flex-1 truncate text-[1.1875rem]/6.5 font-semibold">{person.name}</span>
            {!person.friend && <span className="text-muted">New</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
