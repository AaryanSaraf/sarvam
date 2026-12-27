import { useState } from "react";
import { ScrollView, View } from "react-native";
import type { Due } from "@shared/accounts";

import { useInvite } from "../invite";
import { useLoaded } from "../ledger";
import { useNav, useStatusBar } from "../nav";
import { getFriend } from "../server";
import { QuietButton, RoundButton } from "../ui/buttons";
import { Header } from "../ui/Header";
import { Opening } from "../ui/Opening";
import { useToast } from "../ui/Toast";
import { AnswerView } from "./AnswerView";
import { FriendSheet } from "./FriendSheet";
import { HomeTalk } from "./HomeTalk";
import { askToTakeBack, PaySheet } from "./PaySheet";

/** One friend, what's owed and why. */
export function FriendScreen({ id }: { id: string }) {
  const nav = useNav();
  const toast = useToast();
  const invite = useInvite();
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
      hint={`Try “${{ in: `${friend.called} ने पूरे पैसे दे दिए`, owed: `मैंने ${friend.called} को पैसे दे दिए`, even: `chai के 60, ${friend.called} के साथ` }[page.way]}”`}
      example={`${friend.called} paid me back 500`}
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
            {friend.mine && <RoundButton label={`Change ${friend.name}’s name or picture`} icon="pencil" onPress={() => setEditing(true)} />}
          </Header>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
            <AnswerView
              answer={page}
              known={[friend]}
              onOpen={(split) => nav.push({ screen: "split", id: split })}
              onPayment={({ what, batch }) => batch && askToTakeBack(what, batch, toast)}
            >
              {(page.way !== "even" || (friend.mine && !friend.on_paisay)) && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2, marginBottom: 20 }}>
                  {page.way === "in" && friend.mine && (
                    <QuietButton icon="share-2" onPress={() => remind(friend.id)}>
                      {`Remind ${friend.name}`}
                    </QuietButton>
                  )}
                  {page.way !== "even" && (
                    <QuietButton
                      icon="check"
                      onPress={() => setDue(page.way === "in" ? { by: friend, to: me, amount: page.amount } : { by: me, to: friend, amount: page.amount })}
                    >
                      Mark as paid
                    </QuietButton>
                  )}
                  {friend.mine && !friend.on_paisay && (
                    <QuietButton icon="share-2" onPress={() => invite({ friend: friend.id })}>
                      Invite to PaiSay
                    </QuietButton>
                  )}
                </View>
              )}
            </AnswerView>
          </ScrollView>
        </>
      )}
    </HomeTalk>
  );
}
