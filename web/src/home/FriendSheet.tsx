import { leaveFriend, useFriendForm } from "@shared/accounts";
import type { Friend } from "@shared/server";

import { QuietButton } from "../ui/buttons";
import { Field, PickFace } from "../ui/forms";
import { useNotices } from "../ui/notices";
import { Sheet } from "../ui/Sheet";

/** A friend's name and picture. Without a friend, a new one. */
export function FriendSheet({ friend, onSaved, onClose }: { friend?: Friend; onSaved?: (id: string) => void; onClose: () => void }) {
  const { toast, ask } = useNotices();
  const form = useFriendForm(friend, onSaved);
  function askToDisconnect() {
    if (!friend) return;
    ask({
      title: `Disconnect ${friend.name}?`,
      text: "You each keep only the expenses you added yourselves, so what’s owed can change. A new invite connects you again.",
      no: "Stay connected",
      yes: "Disconnect",
      async onYes() {
        if (await leaveFriend(friend, toast)) onClose();
      },
    });
  }

  return (
    <Sheet title={friend?.name ?? "Add a friend"} save={friend ? "Save" : "Add"} onSave={form.save} onClose={onClose}>
      <Field
        label={friend?.on_paisay ? "What you call them" : "Name"}
        value={form.name}
        onChange={form.setName}
        maxLength={30}
        autoCapitalize="words"
        autoFocus={!friend}
        problem={form.problem}
      />
      {friend?.on_paisay && <p className="mt-2 text-[0.9375rem]/5.5 text-muted">{friend.name} is the username they chose. When you talk, both names work.</p>}
      <PickFace person={form.looks} face={form.face} onPick={form.setFace} />
      {friend?.on_paisay && (
        <QuietButton onClick={askToDisconnect} className="mt-5">
          Disconnect {friend.name}
        </QuietButton>
      )}
    </Sheet>
  );
}
