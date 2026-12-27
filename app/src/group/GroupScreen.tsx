import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Rect } from "react-native-svg";

import { onDay } from "../days";
import { HomeTalk } from "../home/HomeTalk";
import { askToTakeBack } from "../home/PaySheet";
import { useLoaded } from "../ledger";
import { rupees } from "../money";
import { useNav, useStatusBar } from "../nav";
import { type Friend, getGroup, getHome, type GroupPage } from "../server";
import { themed } from "../theme";
import { color, khata } from "../tokens";
import { Press, Row, RoundButton } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Top } from "../ui/Header";
import { Opening } from "../ui/Opening";
import { Tile } from "../ui/Tile";
import { useToast } from "../ui/Toast";
import { Amount, fitted, Words } from "../ui/Words";
import { GroupSheet } from "./GroupSheet";

const MOST_FACES = 4;

/** One group: what comes back from it, and what was spent. */
export function GroupScreen({ id }: { id: string }) {
  const nav = useNav();
  const { value: group, problem, missing } = useLoaded(() => getGroup(id));
  const { value: home } = useLoaded(getHome);
  const [editing, setEditing] = useState(false);
  useStatusBar(group ? "light" : "dark");
  if (!group) return <Opening problem={missing ? "This group isn’t here any more." : problem} onBack={nav.back} />;

  const { members } = group;
  const page = (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Cover group={group} me={home?.me.face ?? null} onEdit={group.by ? undefined : () => setEditing(true)} />
      {group.by && (
        <Words size={15} line={21} tone={color.muted} style={{ paddingHorizontal: 20, paddingTop: 14 }}>
          {`This is ${group.by}’s group, so only ${group.by} can add to it. You see what you’re part of.`}
        </Words>
      )}
      <Spent group={group} />
    </ScrollView>
  );
  // What's said to the microphone would have to go in the group, and only its owner can add to it
  if (group.by) return <View style={{ flex: 1 }}>{page}</View>;
  return (
    <HomeTalk
      group={id}
      known={members}
      hint={group.expenses.length && members[0] ? `Try “${members[0].called} का कितना बाकी है?”` : "Try “dinner के 1,200, मैंने दिए”"}
      example="Petrol 900, I paid"
      sheet={editing && <GroupSheet group={group} friends={everyone(home?.friends.filter((one) => one.mine) ?? [], members)} onRemoved={nav.back} onClose={() => setEditing(false)} />}
    >
      {() => page}
    </HomeTalk>
  );
}

/** Friends, with anyone from the group who isn't loaded yet. */
const everyone = (friends: Friend[], members: Friend[]) => [...friends, ...members.filter((one) => !friends.some(({ id }) => id === one.id))];

function Cover({ group, me, onEdit }: { group: GroupPage; me: Friend["face"]; onEdit?: () => void }) {
  const nav = useNav();
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const { cover, spine, stitch } = khata[group.cover];
  const text = rupees(Math.abs(group.balance));
  const people = [{ id: "me", name: "You", face: me }, ...group.members];
  const shown = people.length > MOST_FACES ? people.slice(0, MOST_FACES - 1) : people;
  return (
    <View onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)} style={{ backgroundColor: cover, paddingBottom: 32 }}>
      {height > 0 && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Rect x={12} y={top + 4} width={width - 24} height={height - top - 16} rx={32} fill="none" stroke={stitch} strokeWidth={2} strokeDasharray="8 7" />
        </Svg>
      )}
      <Top sides={26}>
        <RoundButton label="Back" icon="chevron-left" onPress={nav.back} back={spine} tone={khata.onCover} />
        <View style={{ flex: 1 }} />
        <Press label={`${people.length} people${onEdit ? ". Change the group" : ""}`} onPress={onEdit ?? (() => undefined)} style={{ flexDirection: "row", alignItems: "center", minHeight: 44 }}>
          {shown.map((person, i) => (
            <Face key={person.id} person={person} size={34} ring={cover} style={{ marginLeft: i ? -10 : 0 }} />
          ))}
          {people.length > shown.length && (
            <View style={[styles.others, { borderColor: cover, backgroundColor: spine }]}>
              <Words size={15} line={20} weight={700} tone={khata.onCover} allowFontScaling={false}>{`+${people.length - shown.length}`}</Words>
            </View>
          )}
        </Press>
      </Top>
      <View style={{ paddingHorizontal: 32 }}>
        <Words size={23} line={28} weight={600} tone={khata.onCover} accessibilityRole="header" numberOfLines={2}>
          {group.name}
        </Words>
        <Amount wide size={fitted(text, width - 64, 66)} tone={khata.onCover}>
          {text}
        </Amount>
        <View style={styles.under}>
          <Words tone={khata.onCover} style={{ flex: 1 }}>
            {group.balance > 0 ? "to come back to you" : group.balance < 0 ? "for you to give" : group.transfers.length ? "You’re settled here" : "All settled"}
          </Words>
          {group.transfers.length > 0 && (
            <Press onPress={() => nav.push({ screen: "settle", group: group.id })} style={styles.settle}>
              <Words weight={600} tone={khata.ink}>Settle up</Words>
            </Press>
          )}
        </View>
      </View>
    </View>
  );
}

function Spent({ group }: { group: GroupPage }) {
  const nav = useNav();
  const toast = useToast();
  const name = (id: string) => group.members.find((one) => one.id === id)?.name ?? "Someone";
  const lines: { key: string; day: string; line: ReactNode }[] = [
    ...group.expenses.map(({ split, day, what, category, paid_by, amount, mine }) => ({
      key: split,
      day,
      line: (
        <Row onPress={() => nav.push({ screen: "split", id: split })} style={styles.row}>
          <Tile category={category} />
          <View style={{ flex: 1 }}>
            <Words size={18} line={23} weight={600} numberOfLines={1}>
              {what}
            </Words>
            <Words size={15} line={19} tone={color.muted} numberOfLines={1}>{`${paid_by === "me" ? "You" : name(paid_by)} paid ${rupees(amount)}`}</Words>
          </View>
          {mine ? (
            <View style={{ alignItems: "flex-end" }}>
              <Amount size={19} line={23} tone={mine > 0 ? color.moneyIn : color.moneyOwed}>
                {rupees(Math.abs(mine))}
              </Amount>
              <Words size={15} line={19} tone={color.muted}>
                {mine > 0 ? "you lent" : "you owe"}
              </Words>
            </View>
          ) : (
            <Words size={15} tone={color.muted}>
              Not you
            </Words>
          )}
        </Row>
      ),
    })),
    ...group.payments.map(({ batch, day, by, to, amount }, i) => {
      const what = `${by === "me" ? "You" : name(by)} paid ${to === "me" ? "you" : name(to)}`;
      return {
        key: `${batch}${i}`,
        day,
        line: (
          <Row onPress={() => askToTakeBack(what, batch, toast)} style={styles.row}>
            <Tile category="other" icon="arrow-left-right" />
            <View style={{ flex: 1 }}>
              <Words size={18} line={23} weight={600} numberOfLines={1}>
                {what}
              </Words>
              <Words size={15} line={19} tone={color.muted}>
                {onDay(day)}
              </Words>
            </View>
            <Amount size={19}>{rupees(amount)}</Amount>
          </Row>
        ),
      };
    }),
  ].sort((a, b) => b.day.localeCompare(a.day));

  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
      {lines.map(({ key, line }) => (
        <View key={key} style={styles.line}>
          {line}
        </View>
      ))}
      {!lines.length && (
        <Words tone={color.muted} style={{ textAlign: "center", marginTop: 40, paddingHorizontal: 24 }}>
          {group.by ? "Nothing with you in it yet." : "Nothing spent here yet. Scan a bill or say what you spent, and it goes in this group."}
        </Words>
      )}
    </View>
  );
}

const styles = themed(() => ({
  others: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, marginLeft: -10, alignItems: "center", justifyContent: "center" },
  under: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, marginTop: 8 },
  settle: { minHeight: 44, justifyContent: "center", paddingHorizontal: 20, borderRadius: 22, backgroundColor: khata.onCover },
  line: { borderBottomWidth: 1, borderColor: color.line },
  row: { gap: 13, minHeight: 62, paddingVertical: 6, borderRadius: 12 },
}));
