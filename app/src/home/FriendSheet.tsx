import { useState } from "react";
import { Alert, View } from "react-native";

import { attempt, ledgerChanged } from "../ledger";
import { addFriend, changeFriend, disconnect, type Friend } from "../server";
import { color } from "../tokens";
import { QuietButton } from "../ui/buttons";
import { Field, PickFace } from "../ui/forms";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { Words } from "../ui/Words";

/** A friend's name and picture. Without a friend, a new one. */
export function FriendSheet({ friend, onSaved, onClose }: { friend?: Friend; onSaved?: (id: string) => void; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(friend?.called ?? "");
  const [face, setFace] = useState(friend?.face ?? null);
  const [checked, setChecked] = useState(false);
  function save() {
    setChecked(true);
    if (!name.trim()) return;
    return attempt(async () => {
      const saved = await (friend ? changeFriend(friend.id, name.trim(), face) : addFriend(name.trim(), face));
      ledgerChanged();
      onSaved?.(saved.id);
    });
  }
  function askToDisconnect() {
    if (!friend) return;
    Alert.alert(`Disconnect ${friend.name}?`, "You each keep only the expenses you added yourselves, so what’s owed can change. A new invite connects you again.", [
      { text: "Stay connected", style: "cancel" },
      {
        text: "Disconnect",
        style: "destructive",
        async onPress() {
          const problem = await attempt(() => disconnect(friend.id));
          ledgerChanged();
          toast({ text: problem || "You’re not connected any more" });
          if (!problem) onClose();
        },
      },
    ]);
  }
  return (
    <Sheet title={friend?.name ?? "Add a friend"} save={friend ? "Save" : "Add"} onSave={save} onClose={onClose}>
      <Field
        label={friend?.on_paisay ? "What you call them" : "Name"}
        value={name}
        onChange={setName}
        maxLength={30}
        autoCapitalize="words"
        autoFocus={!friend}
        problem={checked && !name.trim() ? "Enter a name" : undefined}
      />
      {friend?.on_paisay && (
        <Words size={15} line={21} tone={color.muted} style={{ marginTop: 8 }}>
          {`${friend.name} is the username they chose. When you talk, both names work.`}
        </Words>
      )}
      <PickFace person={{ id: "new", colour: 2, ...friend, name: name.trim() || "?" }} face={face} onPick={setFace} />
      {friend?.on_paisay && (
        <View style={{ alignItems: "flex-start", marginTop: 20 }}>
          <QuietButton onPress={askToDisconnect}>{`Disconnect ${friend.name}`}</QuietButton>
        </View>
      )}
    </Sheet>
  );
}
