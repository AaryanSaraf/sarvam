import { Check, Pencil, Share2 } from "lucide-react";
import { useState } from "react";
import type { Due } from "@shared/accounts";
import { getFriend } from "@shared/server";

import { useLoaded } from "../ledger";
import { QuietButton, RoundButton } from "../ui/buttons";
import { Header, Opening, useBack, useTitle } from "../ui/Page";
import { AnswerView } from "./AnswerView";
import { FriendSheet } from "./FriendSheet";
import { useAbout, useRemind } from "./about";
import { PaySheet, useTakeBack } from "./PaySheet";
import { useInvite } from "./useInvite";

/** One friend, what's owed and why. */
export function FriendPage({ id }: { id: string }) {
  const { value: page, problem, missing, reload } = useLoaded(id, () => getFriend(id));
  const remind = useRemind();
  const invite = useInvite();
  const takeBack = useTakeBack();
  const { to } = useBack("/");
  const [due, setDue] = useState<Due>();
  const [editing, setEditing] = useState(false);
  const friend = page?.friend;
  useTitle(friend?.name ?? "");

  const called = friend?.called ?? "";
  const way = page?.way ?? "even";
  const shared = `Movie tickets 700, half each with ${called}`;
  const examples = {
    in: [`${called} ने पूरे पैसे दे दिए`, shared, `Why does ${called} owe me?`],
    owed: [`मैंने ${called} को पैसे दे दिए`, shared, `Why do I owe ${called}?`],
    even: [`chai के 60, ${called} के साथ`, shared],
  }[way];
  useAbout({
    known: friend ? [friend] : [],
    examples: friend ? examples : [],
    example: way === "owed" ? `I paid ${called} 500` : `${called} paid me back 500`,
  });

  if (!page || !friend)
    return (
      <>
        <Header back={{ to }} isHere />
        <Opening problem={missing ? "This friend isn’t here any more." : problem} onRetry={missing ? undefined : reload} />
      </>
    );

  const me = { id: "me", name: "You" };
  const canInvite = friend.mine && !friend.on_paisay;
  return (
    <>
      <Header back={{ to }} isHere>
        {friend.mine && <RoundButton label={`Change ${friend.name}’s name or picture`} icon={Pencil} onClick={() => setEditing(true)} />}
      </Header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-5 wide:px-8">
          <AnswerView answer={page} known={[friend]} onPayment={({ what, batch }) => batch && takeBack(what, batch)}>
            {(way !== "even" || canInvite) && (
              <div className="mt-0.5 mb-5 flex flex-wrap gap-2">
                {way === "in" && friend.mine && (
                  <QuietButton icon={Share2} onClick={() => remind(friend.id)}>
                    Remind {friend.name}
                  </QuietButton>
                )}
                {way !== "even" && (
                  <QuietButton icon={Check} onClick={() => setDue(way === "in" ? { by: friend, to: me, amount: page.amount } : { by: me, to: friend, amount: page.amount })}>
                    Mark as paid
                  </QuietButton>
                )}
                {canInvite && (
                  <QuietButton icon={Share2} onClick={() => invite({ friend: friend.id })}>
                    Invite to PaiSay
                  </QuietButton>
                )}
              </div>
            )}
          </AnswerView>
        </div>
      </div>
      {due && <PaySheet due={due} onClose={() => setDue(undefined)} />}
      {editing && <FriendSheet friend={friend} onClose={() => setEditing(false)} />}
    </>
  );
}
