import { useState } from "react";
import { ScrollView, View } from "react-native";

import { attempt, ledgerChanged, useLoaded } from "../ledger";
import { useNav, useStatusBar } from "../nav";
import { changeFriend, type Friend, getFriend } from "../server";
import { QuietButton, RoundButton } from "../ui/buttons";
import { Field, PickFace } from "../ui/forms";
import { Header } from "../ui/Header";
import { Opening } from "../ui/Opening";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { AnswerView } from "./AnswerView";
import { HomeTalk } from "./HomeTalk";
import { askToTakeBack, type Due, PaySheet } from "./PaySheet";

/** One friend, what's owed and why. */
export function FriendScreen({ id }: { id: string }) {
  const nav = useNav();
  const toast = useToast();
  const { value: page, problem, missing } = useLoaded(() => getFriend(id));
  const [due, setDue] = useState<Due>();
  const [editing, setEditing] = useState(false);
  useStatusBar("dark");

  const friend = page?.friend;
  if (!page || !friend) return <Opening problem={missing ? "This friend isn’t here any more." : problem} onBack={nav.back} />;

  const me = { id: "me", name: "You" };
  return (
    <HomeTalk
      known={[friend]}
      hint={page.way === "owed" ? `Try “मैंने ${friend.name} को पैसे दे दिए”` : `Try “${friend.name} ने पूरे पैसे दे दिए”`}
      example={`${friend.name} paid me back 500`}
      sheet={
        due ? (
          <PaySheet due={due} onClose={() => setDue(undefined)} />
        ) : (
          editing && <FriendSheet friend={friend} onClose={() => setEditing(false)} />
        )
      }
    >
      {(remind) => (
        <>
          <Header onBack={nav.back}>
            <RoundButton label={`Change ${friend.name}’s name or picture`} icon="pencil" onPress={() => setEditing(true)} />
          </Header>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
            <AnswerView
              answer={page}
              known={[friend]}
              onOpen={(split) => nav.push({ screen: "split", id: split })}
              onPayment={({ what, batch }) => batch && askToTakeBack(what, batch, toast)}
            >
              {page.way !== "even" && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2, marginBottom: 20 }}>
                  {page.way === "in" && (
                    <QuietButton icon="share-2" onPress={() => remind(friend.id)}>
                      {`Remind ${friend.name}`}
                    </QuietButton>
                  )}
                  <QuietButton
                    icon="check"
                    onPress={() => setDue(page.way === "in" ? { by: friend, to: me, amount: page.amount } : { by: me, to: friend, amount: page.amount })}
                  >
                    Mark as paid
                  </QuietButton>
                </View>
              )}
            </AnswerView>
          </ScrollView>
        </>
      )}
    </HomeTalk>
  );
}

function FriendSheet({ friend, onClose }: { friend: Friend; onClose: () => void }) {
  const [name, setName] = useState(friend.name);
  const [face, setFace] = useState(friend.face);
  const [checked, setChecked] = useState(false);
  function save() {
    setChecked(true);
    if (!name.trim()) return;
    return attempt(async () => {
      await changeFriend(friend.id, name.trim(), face);
      ledgerChanged();
    });
  }
  return (
    <Sheet title={friend.name} onSave={save} onClose={onClose}>
      <Field label="Name" value={name} onChange={setName} maxLength={30} autoCapitalize="words" problem={checked && !name.trim() ? "Enter a name" : undefined} />
      <PickFace person={{ ...friend, name: name.trim() || "?" }} face={face} onPick={setFace} />
    </Sheet>
  );
}
