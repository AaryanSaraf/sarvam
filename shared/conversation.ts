import { useEffect, useRef, useState } from "react";

import type { Friend, View } from "./server.ts";
import { lastReply, type Split, useAlike, useMarked } from "./useSplit.ts";
import type { Conversation, Talking } from "./useTalk.ts";

/** What the microphone does with a split. `saved` when what they said saved it, which ends the conversation. */
export function aboutSplit(split: Split, saved: (spoken: boolean) => void): Conversation<View> {
  return {
    say: split.say,
    paused: split.show,
    reply: (answer, spoken) => (answer.talk.topic === "saved" ? saved(spoken) : lastReply(answer)),
  };
}

/** What there is to show while a split is talked over. `speak` when it was said on Home and is answered here. */
export function useTalkedOver(view: View, split: Split, talk: Talking, speak: boolean | undefined) {
  const said = lastReply(view);
  const hasStarted = useRef(false);
  useEffect(() => {
    if (!speak || hasStarted.current) return;
    hasStarted.current = true;
    talk.sayAloud(said);
  });
  const isIdle = talk.phase === "idle";
  useEffect(() => {
    if (isIdle) split.forgetPreview();
  }, [isIdle]);

  const [chosen, choose] = useState<"bill" | "shares">();
  // Whatever they went back to look at, a new answer moves things on
  const answered = view.talk.reply ? view.version : 0;
  useEffect(() => {
    if (answered) choose(undefined);
  }, [answered]);

  const { draft, sums } = split.preview ?? view;
  const { marked, isTalking, isAsking } = useMarked(view, split, talk);
  const topic = view.talk.reply ? view.talk.topic : view.next.topic;
  const isTold = draft.no_bill;
  const isFinished = topic === "done" || (topic === "saved" && !sums.unassigned);
  const [first, second] = draft.items.map((item) => item.name);
  return {
    said,
    /** With what went wrong, wherever it did. */
    talk: split.problem && !talk.problem ? { ...talk, problem: split.problem } : talk,
    draft,
    sums,
    marked,
    isTalking,
    isAsking,
    isIdle,
    isTold,
    title: (isTold ? draft.items[0]?.name : draft.place) || "Your bill",
    /** The bill or everyone's share, where only one of them fits. */
    choose,
    showsShares: !isTold && (chosen ?? (isFinished ? "shares" : "bill")) === "shares",
    /** Every dish is somebody's, so there are shares to see. */
    hasShares: !isTold && ["paid", "payer", "done"].includes(view.next.topic),
    canSend: isFinished && !sums.unassigned,
    canRemove: view.saved !== "no" || !isTold,
    /** For an expense without a bill: what just changed, since the first time all of it is new. */
    changes: { marked: isTalking || split.was?.total ? marked : [], was: split.preview ? view.sums : split.was },
    starter: topic !== "start" ? "" : isTold ? "“नहीं, Karan भी था”" : `“${first ?? "Paneer"} सबने share किया${second ? `, ${second} Rahul का था` : ""}”`,
    example: isTold ? "Karan was there too" : "Rahul had 2 naan",
    saveLabel: view.saved === "changed" ? "Save the change" : "Save",
    alike: useAlike(view),
    /** Someone new on it turned out to be this friend. Resolves to what went wrong, or "". */
    pick(person: string, friend: Friend) {
      const people = view.draft.people.map((one) => (one.id === person ? { ...one, name: friend.name } : one));
      return split.edit({ ...view.draft, people }, view);
    },
  };
}

export const removing = ({ saved }: View) =>
  saved === "no"
    ? { title: "Remove this bill?", text: "This can’t be undone." }
    : { title: "Remove this expense?", text: "What everyone owes for it goes too. This can’t be undone." };
