import type { ReactNode } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { rupees } from "@shared/money";
import { called, whatChanged, whatTheyHad } from "@shared/names";

import type { Draft, Friend, Sums, View as Split } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { QuietButton, Row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Amount, fitted, Words } from "../ui/Words";
import type { Opened } from "./Bill";
import { Hint } from "./Hint";

export type Newcomers = {
  knows: Split["knows"];
  /** Friends that somebody new could be. */
  alike: Record<string, Friend[]>;
  onPick: (person: string, friend: Friend) => void;
};

/** What each person had, and what that comes to. */
export function Shares({ draft, sums, knows, alike, onPick, onOpen, onBack, children }: Newcomers & { draft: Draft; sums: Sums; onOpen: (opened: Opened) => void; onBack: () => void; children?: ReactNode }) {
  const { width } = useWindowDimensions();
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const billed = draft.total ?? sums.lines_total;
  const total = rupees(sums.total);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 72 }}>
      {billed === sums.total ? (
        <Words size={18} tone={color.muted}>
          The whole bill
        </Words>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 6 }}>
          <Amount size={18} line={25} tone={color.muted} struck accessibilityLabel={`Instead of ${rupees(billed)}`}>
            {rupees(billed)}
          </Amount>
          <Words size={18} tone={color.muted}>
            {whatChanged(draft)}
          </Words>
        </View>
      )}
      <Amount wide size={fitted(total, width - 40, 72)}>
        {total}
      </Amount>
      <View style={styles.list}>
        {draft.people.map((person) => (
          <View key={person.id} style={styles.line}>
          <Row onPress={() => onOpen({ what: "person", id: person.id })} style={styles.row}>
            <Face person={person} size={48} />
            <View style={{ flex: 1 }}>
              <Words size={19} line={24} weight={600}>
                {called(person)}
              </Words>
              {knows[person.id] === "new" && (
                <Words size={15} line={20} weight={600}>
                  Not in your friends yet
                </Words>
              )}
              <Words size={15} line={20} tone={color.muted}>
                {[whatTheyHad(person.id, draft) || "Nothing on the bill", person.id === draft.paid_by ? "paid the bill" : ""].filter(Boolean).join(", ")}
              </Words>
            </View>
            <Amount size={22} line={28}>
              {rupees(amounts[person.id] ?? 0)}
            </Amount>
          </Row>
          <Hint indent={66} friends={alike[person.id]} onPick={(friend) => onPick(person.id, friend)} />
          </View>
        ))}
      </View>
      <View style={styles.more}>
        {!draft.paid_by && draft.people.length > 1 && <QuietButton onPress={() => onOpen({ what: "payer" })}>Who paid?</QuietButton>}
        {sums.unassigned > 0 && <QuietButton onPress={onBack}>{`${rupees(sums.unassigned)} left to split`}</QuietButton>}
        {children}
      </View>
    </ScrollView>
  );
}

const styles = themed(() => ({
  list: { marginTop: 10, borderTopWidth: 1, borderColor: color.line },
  line: { borderBottomWidth: 1, borderColor: color.line },
  row: { minHeight: 74, gap: 14, paddingVertical: 12 },
  more: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 18 },
}));
