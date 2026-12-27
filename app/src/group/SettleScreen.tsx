import { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { Due } from "@shared/accounts";
import { rupees } from "@shared/money";

import { HomeTalk } from "../home/HomeTalk";
import { PaySheet } from "../home/PaySheet";
import { useLoaded } from "../ledger";
import { useNav, useStatusBar } from "../nav";
import { getGroup, getHome, type Transfer } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { QuietButton, Row } from "../ui/buttons";
import { Face, type Someone } from "../ui/Face";
import { Header } from "../ui/Header";
import { Opening } from "../ui/Opening";
import { Amount, Words } from "../ui/Words";

type Who = (id: string) => Someone;

/** The few payments that leave nobody in a group owing anything. */
export function SettleScreen({ group: id }: { group: string }) {
  const nav = useNav();
  const { value: group, problem, missing } = useLoaded(() => getGroup(id));
  const { value: home } = useLoaded(getHome);
  const [due, setDue] = useState<Due>();
  useStatusBar("dark");
  if (!group) return <Opening problem={missing ? "This group isn’t here any more." : problem} onBack={nav.back} />;

  const { transfers, members } = group;
  const who: Who = (one) => (one === "me" ? { id: "me", name: "You", face: home?.me.face ?? null } : (members.find(({ id }) => id === one) ?? { id: one, name: "Someone" }));
  const count = transfers.length;
  const payer = members.find((one) => transfers.some(({ by }) => by === one.id));
  return (
    <HomeTalk
      group={group.by ? undefined : id}
      known={members}
      hint={payer ? `Try “${payer.called} ने पूरे पैसे दे दिए”` : "Try “dinner के 1,200, मैंने दिए”"}
      example={`${payer?.called ?? "Rahul"} paid everything back`}
      sheet={due && <PaySheet due={due} onClose={() => setDue(undefined)} />}
    >
      {(remind) => (
        <>
          <Header title={`Settle ${group.name}`} onBack={nav.back} />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
            <Words size={27} line={32} weight={700} style={{ letterSpacing: -0.4, marginTop: 2, marginBottom: 14 }}>
              {count ? `${count} ${count === 1 ? "payment clears" : "payments clear"} everything` : "Everyone’s settled"}
            </Words>
            <Diagram transfers={transfers} who={who} />
            {transfers.map(({ by, to, amount }) => {
              const [from, towards] = [who(by), who(to)];
              const text = `${from.name} ${by === "me" ? "pay" : "pays"} ${to === "me" ? "you" : towards.name}`;
              return (
                <View key={`${by}${to}`} style={styles.line}>
                  <Row label={`${text} ${rupees(amount)}. Mark as paid`} onPress={() => setDue({ by: from, to: towards, amount, group: id })} style={styles.row}>
                    <Face person={from} size={40} />
                    <View style={{ flex: 1 }}>
                      <Amount size={18} line={23}>
                        {rupees(amount)}
                      </Amount>
                      <Words size={15} line={19} tone={color.muted} numberOfLines={1}>
                        {text}
                      </Words>
                    </View>
                    {to !== "me" && <Words weight={600}>Mark as paid</Words>}
                  </Row>
                  {to === "me" && <QuietButton onPress={() => remind(by, id)}>Send UPI link</QuietButton>}
                </View>
              );
            })}
            {count > 0 && (
              <Words size={15} line={20} tone={color.muted} style={{ marginTop: 14 }}>
                Tap a payment once it’s been made.
              </Words>
            )}
          </ScrollView>
        </>
      )}
    </HomeTalk>
  );
}

// Measured on the canvas, 350 wide
const WIDE = 350;
const HIGH = 262;
const arrows = [
  { line: "M56 176C56 110 92 62 128 46", head: "M142 40l-22-3 9 21z", pill: [32, 98] },
  { line: "M175 172V96", head: "M175 78l-10 18h20z", pill: [136, 118] },
  { line: "M294 176C294 110 258 62 222 46", head: "M208 40l20-1-8 18z", pill: [240, 98] },
] as const;
const places = { 1: [1], 2: [0, 2], 3: [0, 1, 2] } as const;

/** Who pays whom, when everyone pays the same person. Thicker for more money. */
function Diagram({ transfers, who }: { transfers: Transfer[]; who: Who }) {
  const { width } = useWindowDimensions();
  const [first] = transfers;
  const spots = places[transfers.length as 1 | 2 | 3];
  if (!first || !spots || transfers.some(({ to }) => to !== first.to)) return null;

  const scale = Math.min(1, (width - 40) / WIDE);
  const most = Math.max(...transfers.map(({ amount }) => amount));
  const tone = first.to === "me" ? color.moneyIn : color.text;
  const drawn = transfers.map((transfer, i) => ({ ...transfer, spot: spots[i] ?? 1, arrow: arrows[spots[i] ?? 1] }));
  return (
    <View aria-hidden style={{ alignSelf: "center", width: WIDE * scale, height: HIGH * scale, marginBottom: 12 }}>
      <View style={{ width: WIDE, height: HIGH, transformOrigin: "top left", transform: [{ scale }] }}>
        <Svg width={WIDE} height={HIGH} viewBox={`0 0 ${WIDE} ${HIGH}`} style={StyleSheet.absoluteFill}>
          {drawn.map(({ by, amount, arrow }) => (
            <Path key={by} d={arrow.line} fill="none" stroke={tone} strokeWidth={3 + (6 * amount) / most} strokeLinecap="round" />
          ))}
          {drawn.map(({ by, arrow }) => (
            <Path key={by} d={arrow.head} fill={tone} />
          ))}
        </Svg>
        <Face person={who(first.to)} size={70} style={{ position: "absolute", left: 140, top: 0 }} />
        {drawn.map(({ by, amount, spot, arrow }) => (
          <View key={by}>
            <View style={{ position: "absolute", left: [6, 125, 244][spot], top: 172, width: 100, alignItems: "center" }}>
              <Face person={who(by)} size={62} />
              <Words size={17} line={22} weight={600} numberOfLines={1} style={{ marginTop: 4 }}>
                {who(by).name}
              </Words>
            </View>
            <View style={[styles.pill, { left: arrow.pill[0] - 11, top: arrow.pill[1] }]}>
              <Amount size={18} line={24} adjustsFontSizeToFit>
                {rupees(amount)}
              </Amount>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  line: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderColor: color.line },
  row: { flex: 1, gap: 12, minHeight: 64, paddingVertical: 6, borderRadius: 12 },
  pill: {
    position: "absolute",
    width: 100,
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.sheet,
    borderWidth: 1,
    borderColor: color.line,
  },
}));
