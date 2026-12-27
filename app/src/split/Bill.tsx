import { type ComponentRef, type ReactNode, useEffect, useRef } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { rupees } from "@shared/money";
import { called, extraName, whoHad } from "@shared/names";
import { isMoreThanOne, show } from "@shared/units";

import type { Draft, Item, Sums } from "../server";
import { themed } from "../theme";
import { color, shadow } from "../tokens";
import { QuietButton, Row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Land, Marked } from "../ui/moves";
import { Amount, Words } from "../ui/Words";

/** Something on the bill to look at or change. Without an id, a new one. */
export type Opened =
  | { what: "item" | "extra" | "person"; id?: string }
  | { what: "total" | "paid" | "payer" | "place" | "told" };

const MOST_FACES = 4;

type Props = {
  draft: Draft;
  sums: Sums;
  /** Ids of the lines to point out. */
  marked: string[];
  checking?: boolean;
  /** Whether the lines pointed out are the ones being asked about. */
  asking?: boolean;
  onOpen: (opened: Opened) => void;
  /** More to do, after the buttons for adding something. */
  children?: ReactNode;
};

/** The bill, with faces on what each person had. Nothing here has to be tapped, but every line opens to
 * be fixed by hand. */
export function Bill({ draft, sums, marked, checking, asking, onOpen, children }: Props) {
  const amounts = Object.fromEntries(sums.extras.map((extra) => [extra.id, extra.amount]));
  const payer = draft.people.find((person) => person.id === draft.paid_by);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef<Record<string, { y: number; height: number }>>({});
  const seen = useRef({ from: 0, height: 0 });
  const isMarked = (id: string) => marked.includes(id);

  const markedNow = marked.join();
  useEffect(() => {
    const [first] = markedNow.split(",");
    const place = first && places.current[first];
    const { from, height } = seen.current;
    if (!place || (place.y >= from && place.y + place.height <= from + height - 40)) return;
    scroll.current?.scrollTo({ y: Math.max(0, place.y - height / 3), animated: true });
  }, [markedNow]);

  const line = (id: string) => ({ marked: isMarked(id), onPlace: (y: number, height: number) => (places.current[id] = { y, height }) });
  return (
    <ScrollView
      ref={scroll}
      style={styles.scroll}
      contentContainerStyle={styles.fill}
      onScroll={({ nativeEvent }) => (seen.current.from = nativeEvent.contentOffset.y)}
      onLayout={({ nativeEvent }) => (seen.current.height = nativeEvent.layout.height)}
      scrollEventThrottle={64}
    >
      <View style={styles.paper}>
        {checking && <Line {...line("place")} onPress={() => onOpen({ what: "place" })} name={draft.place || "Name of the place"} faint={!draft.place} />}
        {draft.items.map((item) => {
          const over = sums.items.find((one) => one.id === item.id)?.over ?? "0";
          return (
            <Line
              key={item.id}
              {...line(item.id)}
              onPress={() => onOpen({ what: "item", id: item.id })}
              name={item.quantity > 1 ? `${item.quantity} ${item.name}` : item.name}
              amount={rupees(item.amount)}
              detail={checking ? "" : whoHad(item, draft.people) || (asking && isMarked(item.id) ? "Nobody yet" : "")}
              problem={over === "0" ? "" : `${show(over)} too many`}
              faces={!checking && <Faces item={item} people={draft.people} />}
            />
          );
        })}
        {draft.extras.map((extra) => (
          <Line
            key={extra.id}
            {...line(extra.id)}
            onPress={() => onOpen({ what: "extra", id: extra.id })}
            name={extraName(extra)}
            amount={rupees(amounts[extra.id] ?? 0)}
            detail={
              extra.people.length
                ? `Only ${draft.people
                    .filter(({ id }) => extra.people.includes(id))
                    .map(called)
                    .join(", ")}`
                : ""
            }
            faint
          />
        ))}
        {!checking && amounts.billgap !== undefined && (
          <Line
            {...line("billgap")}
            onPress={() => onOpen({ what: "total" })}
            name={`Difference from the printed ${rupees(draft.total ?? 0)}`}
            amount={rupees(amounts.billgap)}
            faint
          />
        )}
        {draft.paid !== null && (
          <Line {...line("paidgap")} onPress={() => onOpen({ what: "paid" })} name={`Paid ${rupees(draft.paid)} in the end`} amount={rupees(amounts.paidgap ?? 0)} faint />
        )}
        {payer && (
          <Line {...line("payer")} onPress={() => onOpen({ what: "payer" })} name={`${called(payer)} paid`} faces={<Face person={payer} size={30} />} faint />
        )}
        {checking && (
          <Line {...line("total")} onPress={() => onOpen({ what: "total" })} name="Total on the bill" amount={draft.total === null ? "Add" : rupees(draft.total)} />
        )}
        {draft.items.length > 0 && (
          <View style={styles.more}>
            <QuietButton onPress={() => onOpen({ what: "item" })}>Add a dish</QuietButton>
            <QuietButton onPress={() => onOpen({ what: "extra" })}>{checking ? "Add a tax or discount" : "Add a discount or tip"}</QuietButton>
            {!checking && <QuietButton onPress={() => onOpen({ what: "person" })}>Add someone</QuietButton>}
            {!checking && !payer && draft.people.length > 1 && <QuietButton onPress={() => onOpen({ what: "payer" })}>Who paid?</QuietButton>}
            {!checking && draft.paid === null && <QuietButton onPress={() => onOpen({ what: "paid" })}>Set the amount paid</QuietButton>}
            {children}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function Line({
  onPress,
  onPlace,
  name,
  amount,
  detail,
  problem,
  faces,
  marked,
  faint,
}: {
  onPress: () => void;
  onPlace: (y: number, height: number) => void;
  name: string;
  amount?: string;
  detail?: string;
  problem?: string;
  faces?: ReactNode;
  marked: boolean;
  faint?: boolean;
}) {
  return (
    <View onLayout={({ nativeEvent }) => onPlace(nativeEvent.layout.y, nativeEvent.layout.height)} style={styles.dashes}>
      <Row onPress={onPress} label={[name, detail, problem, amount].filter(Boolean).join(", ")} style={[styles.line, { minHeight: faint ? 44 : 58 }]}>
        <View style={styles.grow}>
          <Marked on={marked}>
            <Words size={faint ? 17 : 18} line={faint ? 24 : 23} weight={faint ? 400 : 600} tone={faint && !marked ? color.muted : color.text}>
              {name}
            </Words>
          </Marked>
          {!!detail && (
            <Words size={15} line={19} tone={detail === "Nobody yet" ? color.text : color.muted}>
              {detail}
            </Words>
          )}
          {!!problem && (
            <Words size={15} line={19} tone={color.moneyOwed}>
              {problem}
            </Words>
          )}
        </View>
        {faces}
        {!!amount && (
          <Words size={faint ? 17 : 18} weight={faint ? 400 : 600} tone={faint ? color.muted : color.text} style={styles.amount}>
            {amount}
          </Words>
        )}
      </Row>
    </View>
  );
}

function Faces({ item, people }: { item: Item; people: Draft["people"] }) {
  const having = people.filter((person) => item.had[person.id]);
  const shown = having.length > MOST_FACES ? having.slice(0, MOST_FACES - 1) : having;
  const others = having.length - shown.length;
  return (
    <View style={{ flexDirection: "row" }}>
      {shown.map((person, i) => {
        const units = item.had[person.id] ?? "0";
        const counted = item.quantity > 1 && isMoreThanOne(units);
        return (
          <Land key={person.id} after={i * 60} style={{ marginLeft: i ? -8 : 0, marginRight: counted ? 4 : 0, zIndex: counted ? 1 : 0 }}>
            <Face person={person} size={30} ring={color.sheet} />
            {counted && (
              <View style={styles.count}>
                <Words size={12} line={16} weight={700} tone={color.sheet} allowFontScaling={false}>
                  {show(units)}
                </Words>
              </View>
            )}
          </Land>
        );
      })}
      {others > 0 && (
        <View style={styles.others}>
          <Words size={14} line={20} weight={700} allowFontScaling={false}>{`+${others}`}</Words>
        </View>
      )}
    </View>
  );
}

/** Everyone so far, with what they'd pay right now. */
export function People({ draft, sums, marked, onOpen }: { draft: Draft; sums: Sums; marked: string[]; onOpen: (opened: Opened) => void }) {
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const { width } = useWindowDimensions();
  const [first, ...others] = draft.people;
  if (first && !others.length && !amounts[first.id])
    return (
      <View style={styles.alone}>
        <Face person={first} size={56} />
        <View style={styles.grow}>
          <Words weight={600} line={23}>
            Just you so far.
          </Words>
          <Words tone={color.muted} line={23}>
            Friends show up here when you say their names.
          </Words>
        </View>
      </View>
    );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.people}>
      {draft.people.map((person) => (
        <Row
          key={person.id}
          label={`${called(person)}, ${rupees(amounts[person.id] ?? 0)}`}
          onPress={() => onOpen({ what: "person", id: person.id })}
          style={[styles.person, { minWidth: draft.people.length > 4 ? (width - 12) / 4.5 : 82 }]}
        >
          <Land>
            <Face person={person} size={40} />
          </Land>
          <Marked centred on={marked.includes(person.id)}>
            <Words size={15} line={19} tone={marked.includes(person.id) ? color.text : color.muted} numberOfLines={1} style={{ marginTop: 4 }}>
              {called(person)}
            </Words>
          </Marked>
          <Amount line={20}>{rupees(amounts[person.id] ?? 0)}</Amount>
        </Row>
      ))}
    </ScrollView>
  );
}

const styles = themed(() => ({
  scroll: { flex: 1 },
  fill: { flexGrow: 1, paddingTop: 4 },
  paper: {
    flexGrow: 1,
    marginHorizontal: 12,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 72,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: color.sheet,
    boxShadow: shadow.paper,
  },
  dashes: { borderBottomWidth: 1, borderStyle: "dashed", borderColor: color.tear },
  line: { gap: 10, paddingVertical: 6, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  grow: { flex: 1 },
  amount: { minWidth: 48, textAlign: "right", fontVariant: ["tabular-nums"] },
  more: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 20 },
  count: { position: "absolute", right: -3, bottom: -3, minWidth: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: color.text, alignItems: "center" },
  others: {
    width: 34,
    height: 34,
    marginLeft: -8,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: color.sheet,
    backgroundColor: color.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  alone: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingBottom: 16 },
  people: { flexGrow: 1, justifyContent: "space-around", paddingHorizontal: 12, paddingBottom: 10 },
  person: { flexDirection: "column", paddingHorizontal: 4, paddingVertical: 4, borderRadius: 12 },
}));
