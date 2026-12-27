import type { ReactNode } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { onDay } from "@shared/days";
import { rupees } from "@shared/money";
import { called } from "@shared/names";

import type { Draft, Sums } from "../server";
import { themed } from "../theme";
import { color, shadow } from "../tokens";
import { QuietButton, Row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Land, Marked } from "../ui/moves";
import { Tile } from "../ui/Tile";
import { Amount, fitted, Words } from "../ui/Words";
import type { Opened } from "./Bill";
import { Hint } from "./Hint";
import type { Newcomers } from "./Shares";

type Props = Newcomers & {
  draft: Draft;
  sums: Sums;
  day: string;
  group: string;
  marked: string[];
  /** Everyone's amounts before the last correction, shown struck through next to the new ones. */
  was?: Sums;
  onOpen: (opened: Opened) => void;
  /** A friend added it, so it can't be changed here. */
  isTheirs?: boolean;
  children?: ReactNode;
};

/** An expense without a bill, to check before it's saved. */
export function Told({ draft, sums, day, group, marked, was, knows, alike, onPick, onOpen, isTheirs, children }: Props) {
  const { width } = useWindowDimensions();
  const [item] = draft.items;
  const total = rupees(sums.total);
  const payer = draft.people.find((person) => person.id === draft.paid_by);
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const before = Object.fromEntries((was?.people ?? []).map((person) => [person.id, person.amount]));
  // Someone joining changes the expense too, but it's their name to point at
  const isRenamed = !!item && marked.includes(item.id) && !draft.people.some(({ id }) => marked.includes(id));
  const about = [onDay(day), payer && `${payer.id === "me" ? "you" : called(payer)} paid`, group].filter(Boolean).join(", ");

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 80 }}>
      <View style={styles.card}>
        <Row onPress={() => onOpen({ what: "told" })} label={`${item?.name ?? "Expense"}, ${about}, ${total}${isTheirs ? "" : ". Change it"}`} style={styles.head}>
          <Tile category={draft.category} size={44} />
          <View style={{ flex: 1 }}>
            <Marked on={isRenamed}>
              <Words size={20} line={24} weight={600}>
                {item?.name ?? "Expense"}
              </Words>
            </Marked>
            <Marked on={marked.some((id) => id === "payer" || id === "day" || id === "group")}>
              <Words size={15} line={20} tone={marked.some((id) => id === "payer" || id === "day" || id === "group") ? color.text : color.muted}>
                {about}
              </Words>
            </Marked>
          </View>
        </Row>
        <Amount wide size={fitted(total, width - 72, 66)} style={{ marginTop: 10, marginBottom: 8 }}>
          {total}
        </Amount>
        {draft.people.map((person) => {
          const amount = amounts[person.id] ?? 0;
          const old = before[person.id];
          return (
            <View key={person.id} style={styles.dashes}>
              <Row onPress={() => onOpen({ what: "person", id: person.id })} style={styles.person}>
                <Land>
                  <Face person={person} size={38} />
                </Land>
                <View style={{ flex: 1 }}>
                  <Marked on={marked.includes(person.id)}>
                    <Words size={19} line={26} weight={600} numberOfLines={1}>
                      {called(person)}
                    </Words>
                  </Marked>
                  {knows[person.id] === "new" && (
                    <Words size={15} line={20} weight={600}>
                      Not in your friends yet
                    </Words>
                  )}
                </View>
                {old !== undefined && old !== amount && old > 0 && (
                  <Amount struck tone={color.muted} accessibilityLabel={`It was ${rupees(old)}`}>
                    {rupees(old)}
                  </Amount>
                )}
                <Amount size={20}>{rupees(amount)}</Amount>
              </Row>
              <Hint indent={50} friends={alike[person.id]} onPick={(friend) => onPick(person.id, friend)} />
            </View>
          );
        })}
      </View>
      <View style={styles.more}>
        {!isTheirs && <QuietButton onPress={() => onOpen({ what: "person" })}>Add someone</QuietButton>}
        {!isTheirs && item && draft.people.length > 1 && <QuietButton onPress={() => onOpen({ what: "item", id: item.id })}>Change the parts</QuietButton>}
        {!payer && draft.people.length > 1 && <QuietButton onPress={() => onOpen({ what: "payer" })}>Who paid?</QuietButton>}
        {children}
      </View>
    </ScrollView>
  );
}

const styles = themed(() => ({
  card: { borderRadius: 26, backgroundColor: color.sheet, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, boxShadow: shadow.paper },
  head: { gap: 12, marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 14 },
  dashes: { borderTopWidth: 1, borderStyle: "dashed", borderColor: color.tear },
  person: { gap: 12, minHeight: 58, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 10 },
  more: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 18, paddingHorizontal: 4 },
}));
