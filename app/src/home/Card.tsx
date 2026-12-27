import { ScrollView, useWindowDimensions, View } from "react-native";

import { whoAmI } from "../ledger";
import { rupees } from "../money";
import { useNav, useStatusBar } from "../nav";
import type { Friend, HomeReply } from "../server";
import { themed } from "../theme";
import { color, shadow } from "../tokens";
import { RoundButton } from "../ui/buttons";
import { Face, type Someone } from "../ui/Face";
import { Top } from "../ui/Header";
import { Khata } from "../ui/Khata";
import { Rise } from "../ui/moves";
import { Amount, fitted, Words } from "../ui/Words";
import { AnswerView } from "./AnswerView";

/** Whether there's something to look at, not only words. */
export const hasCard = ({ answer, payback, group }: HomeReply) => !!(answer || payback || group);

/** What Home's microphone brought back, over the screen they asked from. */
export function Card({ reply, known, onClose }: { reply: HomeReply; known: Someone[]; onClose: () => void }) {
  const nav = useNav();
  useStatusBar("dark");
  const { answer, payback, group } = reply;
  return (
    <View style={{ flex: 1 }}>
      <Top>
        <RoundButton label="Close" icon="x" onPress={onClose} />
        <Words line={22} tone={color.muted} numberOfLines={2} style={{ flex: 1 }}>
          {reply.heard ? `“${reply.heard}”` : ""}
        </Words>
      </Top>
      <Rise style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 72 }}>
          {answer && <AnswerView answer={answer} known={known} onOpen={(id) => nav.push({ screen: "split", id })} />}
          {payback && <Payback payback={payback} />}
          {group && <NewGroup group={group} />}
        </ScrollView>
      </Rise>
    </View>
  );
}

function Payback({ payback: { by, to, amount, left, group } }: { payback: NonNullable<HomeReply["payback"]> }) {
  const { width } = useWindowDimensions();
  const text = rupees(amount);
  const after = left === 0 ? "That clears everything" : left > 0 ? `${rupees(left)} is left after this` : `${rupees(-left)} more than was owed`;
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flexDirection: "row" }}>
          <Face person={whoever(by)} size={48} ring={color.sheet} />
          <Face person={whoever(to)} size={48} ring={color.sheet} style={{ marginLeft: -14 }} />
        </View>
        <View style={{ flex: 1 }}>
          <Words size={20} line={25} weight={600}>{`${by?.name ?? "You"} paid ${to?.name ?? "you"}`}</Words>
          {group && (
            <Words size={15} line={20} tone={color.muted}>
              {group.name}
            </Words>
          )}
        </View>
      </View>
      <Amount wide size={fitted(text, width - 80, 68)} style={{ marginTop: 14, marginBottom: 6 }}>
        {text}
      </Amount>
      <Words tone={color.muted}>{after}</Words>
    </View>
  );
}

const whoever = (friend: Friend | null): Someone => friend ?? whoAmI();

function NewGroup({ group: { name, cover, people } }: { group: NonNullable<HomeReply["group"]> }) {
  return (
    <View style={{ alignItems: "center", paddingTop: 8 }}>
      <Khata name={name} cover={cover} width={150} />
      <View style={[styles.card, { alignSelf: "stretch", marginTop: 24, paddingVertical: 4 }]}>
        {people.map((person, i) => (
          <View key={person.name} style={[styles.person, i > 0 && styles.dashes]}>
            <Face person={person.friend ?? { id: person.name, name: person.name, colour: person.colour }} size={38} />
            <Words size={19} line={26} weight={600} numberOfLines={1} style={{ flex: 1 }}>
              {person.name}
            </Words>
            {!person.friend && <Words tone={color.muted}>New</Words>}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  card: { borderRadius: 26, backgroundColor: color.sheet, padding: 20, boxShadow: shadow.paper },
  person: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 },
  dashes: { borderTopWidth: 1, borderStyle: "dashed", borderColor: color.tear },
}));
