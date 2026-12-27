import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { loadHome, useLoaded } from "../ledger";
import { rupees } from "../money";
import { useNav, useStatusBar } from "../nav";
import { type FriendRow, type GroupRow, type Home, inWords, startSample } from "../server";
import { color, shadow } from "../tokens";
import { Press, QuietButton, Row } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Face } from "../ui/Face";
import { Top } from "../ui/Header";
import { Icon } from "../ui/Icon";
import { Khata } from "../ui/Khata";
import { Land } from "../ui/moves";
import { useToast } from "../ui/Toast";
import { Amount, fitted, Words } from "../ui/Words";
import { GroupSheet } from "../group/GroupSheet";
import { FriendSheet } from "./FriendSheet";
import { HomeTalk } from "./HomeTalk";
import { YouSheet } from "./YouSheet";

type Tab = "friends" | "groups";

/** What's owed, by friend and by group. */
export function HomeScreen() {
  const nav = useNav();
  const { value: home, problem, reload } = useLoaded(loadHome);
  const [tab, setTab] = useState<Tab>("friends");
  const [open, setOpen] = useState<"you" | "group" | "friend">();
  useStatusBar("dark");

  const friends = home?.friends ?? [];
  const isEmpty = home && !friends.length && !home.groups.length;
  const close = () => setOpen(undefined);
  return (
    <HomeTalk
      known={friends}
      hint={tab === "groups" ? "Try “new group, Diwali, Rahul और Tara”" : "Try “auto के 120, Rahul के साथ”"}
      example={tab === "groups" ? "New group, Diwali party, Rahul and Tara" : "Auto 120, with Rahul"}
      sheet={
        open === "you" && home ? (
          <YouSheet me={home.me} onClose={close} />
        ) : (
          (open === "group" && <GroupSheet friends={friends.filter((one) => one.mine)} onSaved={(id) => nav.push({ screen: "group", id })} onClose={close} />) ||
          (open === "friend" && <FriendSheet onSaved={(id) => nav.push({ screen: "friend", id })} onClose={close} />)
        )
      }
    >
      {() => (
        <>
          <Top>
            <Coin size={32} />
            <Words size={21} line={28} weight={700} style={{ flex: 1, paddingTop: 2, letterSpacing: -0.2 }}>
              PaiSay
            </Words>
            {home && (
              <Press label="You and settings" onPress={() => setOpen("you")}>
                <Face person={{ id: "me", name: home.me.name ?? "You", face: home.me.face }} size={44} />
              </Press>
            )}
          </Top>
          <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingBottom: 32 }}>
            {!home ? (
              problem !== "" && (
                <View style={{ alignItems: "center", gap: 16, marginTop: 100 }}>
                  <Words size={18} tone={color.muted} accessibilityRole="alert" style={{ textAlign: "center" }}>
                    {problem}
                  </Words>
                  <QuietButton onPress={reload}>Try again</QuietButton>
                </View>
              )
            ) : isEmpty ? (
              <Empty unfinished={<Unfinished home={home} />} onAdd={() => setOpen("friend")} />
            ) : (
              <>
                {tab === "friends" && <Total home={home} />}
                <View accessibilityRole="tablist" style={[styles.tabs, { marginTop: tab === "friends" ? 22 : 4 }]}>
                  <TabButton name="Friends" chosen={tab === "friends"} onPress={() => setTab("friends")} />
                  <TabButton name="Groups" chosen={tab === "groups"} onPress={() => setTab("groups")} />
                </View>
                {tab === "friends" ? (
                  <>
                    <Unfinished home={home} />
                    {friends.map((friend) => (
                      <FriendLine key={friend.id} friend={friend} onPress={() => nav.push({ screen: "friend", id: friend.id })} />
                    ))}
                    <View style={{ alignItems: "flex-start", marginTop: 16 }}>
                      <QuietButton icon="plus" onPress={() => setOpen("friend")}>
                        Add a friend
                      </QuietButton>
                    </View>
                  </>
                ) : (
                  <Groups groups={home.groups} onOpen={(id) => nav.push({ screen: "group", id })} onNew={() => setOpen("group")} />
                )}
              </>
            )}
          </ScrollView>
        </>
      )}
    </HomeTalk>
  );
}

function Total({ home: { to_come, to_give } }: { home: Home }) {
  const { width } = useWindowDimensions();
  const net = to_come - to_give;
  const text = rupees(Math.abs(net));
  return (
    <View style={{ paddingTop: 6 }}>
      <Words size={18} tone={color.muted}>
        {net > 0 ? "You get back" : net < 0 ? "You owe" : "You’re all settled"}
      </Words>
      <Amount wide size={fitted(text, width - 40, 78)}>
        {text}
      </Amount>
      {to_come > 0 && to_give > 0 && <Words>{`${rupees(to_come)} to come, ${rupees(to_give)} to give`}</Words>}
    </View>
  );
}

function TabButton({ name, chosen, onPress }: { name: string; chosen: boolean; onPress: () => void }) {
  return (
    <Press role="tab" selected={chosen} onPress={onPress} style={[styles.tab, chosen && { borderColor: color.text }]}>
      <Words size={19} line={26} weight={600} tone={chosen ? color.text : color.muted}>
        {name}
      </Words>
    </Press>
  );
}

function FriendLine({ friend, onPress }: { friend: FriendRow; onPress: () => void }) {
  const { balance } = friend;
  return (
    <View style={styles.line}>
      <Row onPress={onPress} style={styles.friend}>
        <Face person={friend} size={46} />
        <View style={{ flex: 1 }}>
          <Words size={19} line={24} weight={600} numberOfLines={1}>
            {friend.name}
          </Words>
          {friend.about !== "" && (
            <Words size={15} line={20} tone={color.muted} numberOfLines={1}>
              {friend.about}
            </Words>
          )}
        </View>
        {balance ? (
          <View style={{ alignItems: "flex-end" }}>
            <Amount size={20} line={24} tone={balance > 0 ? color.moneyIn : color.moneyOwed}>
              {rupees(Math.abs(balance))}
            </Amount>
            <Words size={15} line={20} tone={color.muted}>
              {balance > 0 ? "owes you" : "you owe"}
            </Words>
          </View>
        ) : (
          <Words tone={color.muted}>Settled</Words>
        )}
      </Row>
    </View>
  );
}

function Unfinished({ home: { unfinished } }: { home: Home }) {
  const nav = useNav();
  if (!unfinished) return null;
  const { split, what, amount } = unfinished;
  return (
    <Row onPress={() => nav.push({ screen: "split", id: split })} style={styles.unfinished}>
      <View style={{ flex: 1 }}>
        <Words size={18} line={23} weight={600} numberOfLines={1}>
          {what}
        </Words>
        <Words size={15} line={20} tone={color.muted}>
          Not saved yet. Tap to finish it.
        </Words>
      </View>
      <Amount size={18}>{rupees(amount)}</Amount>
    </Row>
  );
}

function Groups({ groups, onOpen, onNew }: { groups: GroupRow[]; onOpen: (id: string) => void; onNew: () => void }) {
  const { width } = useWindowDimensions();
  const each = (width - 40 - 20) / 2;
  const height = (each * 191) / 165;
  return (
    <View style={styles.groups}>
      {groups.map(({ id, name, cover, by, people, balance }) => {
        const about = balance > 0 ? "you get back" : balance < 0 ? "you owe" : "";
        const count = `${people} ${people === 1 ? "person" : "people"}`;
        return (
          <Press key={id} label={`${name}, ${balance ? `${about} ${rupees(Math.abs(balance))}` : "all settled"}, ${count}`} onPress={() => onOpen(id)} style={{ width: each }}>
            <Khata name={name} cover={cover} width={each} />
            <Amount size={20} line={25} tone={balance > 0 ? color.moneyIn : balance < 0 ? color.moneyOwed : color.text} style={{ marginTop: 8 }}>
              {balance ? rupees(Math.abs(balance)) : "All settled"}
            </Amount>
            <Words size={15} line={20} tone={color.muted}>
              {[count, about, by && `${by}’s`].filter(Boolean).join(", ")}
            </Words>
          </Press>
        );
      })}
      <Press onPress={onNew} style={[styles.newGroup, { width: each, height }]}>
        <Icon name="plus" size={28} />
        <Words weight={600}>New group</Words>
      </Press>
    </View>
  );
}

const table = [
  { id: "me", name: "You", face: "crop", colour: 1 },
  { id: "p2", name: "Rahul", face: "beard", colour: 2 },
  { id: "p3", name: "Priya", face: "long", colour: 3 },
  { id: "p4", name: "Karan", face: "curls", colour: 4 },
] as const;
const example = [
  [112, table],
  [144, [table[1]]],
  [80, [table[0], table[2]]],
  [96, [table[3]]],
] as const;

/** The first time: what this app does, shown on a bill without words. */
function Empty({ unfinished, onAdd }: { unfinished: ReactNode; onAdd: () => void }) {
  const nav = useNav();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function trySample() {
    setBusy(true);
    try {
      const first = await startSample();
      nav.push({ screen: "split", id: first.id, first });
    } catch (error) {
      toast({ text: inWords(error) });
    }
    setBusy(false);
  }
  return (
    <View style={{ flex: 1, justifyContent: "center", gap: 24 }}>
      <View aria-hidden style={styles.example}>
        {example.map(([width, people], row) => (
          <View key={width} style={[styles.exampleRow, row > 0 && styles.dashes]}>
            <View style={{ width, height: 10, borderRadius: 5, backgroundColor: color.line }} />
            <View style={{ flexDirection: "row" }}>
              {people.map((person, i) => (
                <Land key={person.id} after={300 + row * 350 + i * 80} style={{ marginLeft: i ? -8 : 0 }}>
                  <Face person={person} size={28} ring={color.sheet} />
                </Land>
              ))}
            </View>
          </View>
        ))}
      </View>
      <View style={{ gap: 6 }}>
        <Words size={27} line={34} weight={700} accessibilityRole="header" style={{ textAlign: "center", letterSpacing: -0.4 }}>
          Split a bill by saying who had what
        </Words>
        <Words tone={color.muted} style={{ textAlign: "center" }}>
          Scan one, or just say what you spent. Any Indian language works.
        </Words>
      </View>
      <View style={{ alignItems: "center", gap: 12 }}>
        <QuietButton onPress={trySample} disabled={busy}>
          Try it on a sample bill
        </QuietButton>
        <QuietButton icon="plus" onPress={onAdd}>
          Add a friend
        </QuietButton>
      </View>
      {unfinished}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 24, marginBottom: 4 },
  tab: { minHeight: 44, justifyContent: "center", borderBottomWidth: 3, borderColor: "transparent" },
  line: { borderBottomWidth: 1, borderColor: color.line },
  friend: { gap: 14, minHeight: 70, paddingVertical: 8, borderRadius: 12 },
  unfinished: { gap: 12, minHeight: 64, marginTop: 10, marginBottom: 6, paddingHorizontal: 16, borderRadius: 18, backgroundColor: color.sheet, boxShadow: shadow.button },
  groups: { flexDirection: "row", flexWrap: "wrap", columnGap: 20, rowGap: 18, paddingTop: 14 },
  newGroup: { alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, borderWidth: 2, borderStyle: "dashed", borderColor: color.tear },
  example: { alignSelf: "center", width: 264, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 18, backgroundColor: color.sheet, boxShadow: shadow.paper },
  exampleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 46 },
  dashes: { borderTopWidth: 1, borderStyle: "dashed", borderColor: color.tear },
});
