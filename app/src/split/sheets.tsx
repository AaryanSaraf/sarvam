import { useEffect, useState } from "react";
import { View } from "react-native";

import { before, onDay, today } from "../days";
import { useInvite } from "../invite";
import { attempt } from "../ledger";
import { forField, rupees, toPaise } from "../money";
import { called, lineNames } from "../names";
import { addFriend, type Category, type Draft, type Extra, type ExtraKind, getHome, type Group, type Item, newId, type Person, type View as Split } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { QuietButton } from "../ui/buttons";
import { Choice, Field, NEEDS_AMOUNT, PickFace, Pill, Remove, WhoHadIt } from "../ui/forms";
import { type Saving, Sheet } from "../ui/Sheet";
import { categoryNames } from "../ui/Tile";
import { useToast } from "../ui/Toast";
import { Amount, Words } from "../ui/Words";
import { show, step, takeOff } from "../units";
import type { Opened } from "./Bill";

type Props = { view: Split; onSave: (draft: Draft) => Saving; onClose: () => void };

/** Whatever they tapped, to be fixed by hand. */
export function Edit({ opened, ...props }: Props & { opened: Opened }) {
  const { draft } = props.view;
  switch (opened.what) {
    case "item":
      return <ItemSheet {...props} item={draft.items.find((item) => item.id === opened.id)} />;
    case "extra":
      return <ExtraSheet {...props} extra={draft.extras.find((extra) => extra.id === opened.id)} />;
    case "person":
      return <PersonSheet {...props} person={draft.people.find((person) => person.id === opened.id)} />;
    case "place":
      return <PlaceSheet {...props} />;
    case "payer":
      return <PayerSheet {...props} />;
    case "told":
      return <ToldSheet {...props} />;
    default:
      return <AmountSheet {...props} which={opened.what} />;
  }
}

/** What a line says, and once the bill is checked, who had it. */
function ItemSheet({ view, item, onSave, onClose }: Props & { item?: Item }) {
  const { draft, stage } = view;
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1));
  const [amount, setAmount] = useState(item ? forField(item.amount) : "");
  const [people, setPeople] = useState(draft.people);
  const [had, setHad] = useState(item?.had ?? {});
  const [checked, setChecked] = useState(false);
  const count = /^\d{1,3}$/.test(quantity.trim()) ? Number(quantity) : 0;
  const paise = toPaise(amount);

  function save() {
    setChecked(true);
    if (!name.trim() || !count || paise === undefined) return;
    const kept = { pieces: item?.pieces ?? {}, fixed: item?.fixed ?? {} };
    const saved: Item = { ...kept, id: item?.id ?? newId("i", draft.items), name: name.trim(), quantity: count, amount: paise, had };
    // With amounts changed by hand, what was counted in pieces doesn't hold any more
    if (item && JSON.stringify(item.had) !== JSON.stringify(had)) saved.pieces = {};
    const items = item ? draft.items.map((other) => (other.id === item.id ? saved : other)) : [...draft.items, saved];
    return onSave({ ...draft, people, items });
  }

  return (
    <Sheet title={draft.no_bill ? "Everyone’s part" : (item?.name ?? "Add a dish")} onSave={save} onClose={onClose}>
      {stage === "split" && (
        <WhoHadIt
          quantity={count || 1}
          people={people}
          had={had}
          onChange={(people, had) => {
            setPeople(people);
            setHad(had);
          }}
        />
      )}
      {!draft.no_bill && (
        <View style={[styles.fields, stage === "check" && { marginTop: 0 }]}>
          <Field label="Dish" value={name} onChange={setName} maxLength={80} autoFocus={!item} problem={checked && !name.trim() ? "Give it a name" : undefined} />
          <View style={styles.pair}>
            <Field style={{ width: 88 }} label="Quantity" value={quantity} onChange={setQuantity} keyboard="number-pad" problem={checked && !count ? "1 or more" : undefined} />
            <Field
              style={{ flex: 1 }}
              label={count > 1 ? `Price for all ${count}` : "Price"}
              value={amount}
              onChange={setAmount}
              keyboard="decimal-pad"
              placeholder="₹"
              problem={checked && paise === undefined ? NEEDS_AMOUNT : undefined}
            />
          </View>
        </View>
      )}
      {item && !draft.no_bill && (
        <Remove onRemove={() => onSave({ ...draft, items: draft.items.filter((other) => other.id !== item.id) })}>Remove from the bill</Remove>
      )}
    </Sheet>
  );
}

const kinds: Record<ExtraKind, string> = { discount: "Discount", cashback: "Cashback", tip: "Tip", charge: "Extra charge" };

/** Tax, a discount, a tip or cashback. */
function ExtraSheet({ view, extra, onSave, onClose }: Props & { extra?: Extra }) {
  const { draft, stage } = view;
  const [kind, setKind] = useState<ExtraKind>(extra?.kind ?? (stage === "check" ? "charge" : "discount"));
  const [name, setName] = useState(extra?.name ?? "");
  const [unit, setUnit] = useState<"rupees" | "percent">(extra?.percent ? "percent" : "rupees");
  const [size, setSize] = useState(extra ? (extra.percent ? asDecimal(extra.percent) : forField(extra.amount ?? 0)) : "");
  const [upTo, setUpTo] = useState(extra?.up_to ? forField(extra.up_to) : "");
  const [people, setPeople] = useState(extra?.people ?? []);
  const [equally, setEqually] = useState(extra?.equally ?? false);
  const [checked, setChecked] = useState(false);

  const amount = toPaise(size);
  const isPercent = /^\d{1,3}(\.\d+)?$/.test(size.trim()) && Number(size) > 0 && Number(size) <= 100;
  const limit = upTo.trim() ? toPaise(upTo) : null;
  const sizeProblem = unit === "percent" ? (isPercent ? undefined : "Enter a number up to 100") : amount === undefined ? NEEDS_AMOUNT : undefined;
  // Tips and cashback happen after the bill is printed
  const options: Partial<typeof kinds> = stage === "check" ? { charge: "Tax or charge", discount: "Discount" } : kinds;

  function save() {
    setChecked(true);
    if (sizeProblem || limit === undefined) return;
    const saved: Extra = {
      id: extra?.id ?? newId("x", draft.extras),
      kind,
      name: name.trim() || (options[kind] ?? kinds[kind]),
      amount: unit === "rupees" ? (amount ?? 0) : null,
      percent: unit === "percent" ? size.trim() : null,
      up_to: unit === "percent" ? limit : null,
      equally,
      people,
      printed: extra?.printed ?? stage === "check",
    };
    const extras = extra ? draft.extras.map((other) => (other.id === extra.id ? saved : other)) : [...draft.extras, saved];
    return onSave({ ...draft, extras });
  }

  return (
    <Sheet title={extra?.name ?? (stage === "check" ? "Add a tax or discount" : "Add a discount or tip")} onSave={save} onClose={onClose}>
      <View style={[styles.fields, { marginTop: 0 }]}>
        <Choice label="What is it?" options={options} value={kind} onChange={setKind} />
        <View style={styles.pair}>
          <Field
            style={{ flex: 1 }}
            label={unit === "percent" ? "Percent" : "Amount"}
            value={size}
            onChange={setSize}
            keyboard="decimal-pad"
            placeholder={unit === "percent" ? "%" : "₹"}
            problem={checked ? sizeProblem : undefined}
          />
          <Choice label="In" options={{ rupees: "₹", percent: "%" }} value={unit} onChange={setUnit} />
        </View>
        {unit === "percent" && (
          <Field
            label="Up to (optional)"
            value={upTo}
            onChange={setUpTo}
            keyboard="decimal-pad"
            placeholder="₹"
            problem={checked && limit === undefined ? NEEDS_AMOUNT : undefined}
          />
        )}
        <Field label="Name (optional)" value={name} onChange={setName} maxLength={80} placeholder={options[kind]} />
        {stage === "split" && (
          <View>
            <Words tone={color.muted} style={{ marginBottom: 6 }}>
              Who does it count for?
            </Words>
            <View style={styles.wrap}>
              <Pill many chosen={!people.length} onPress={() => setPeople([])}>
                Everyone
              </Pill>
              {draft.people.map((person) => (
                <Pill
                  key={person.id}
                  many
                  chosen={people.includes(person.id)}
                  onPress={() => setPeople(people.includes(person.id) ? people.filter((id) => id !== person.id) : [...people, person.id])}
                >
                  {called(person)}
                </Pill>
              ))}
            </View>
          </View>
        )}
        {stage === "split" && people.length !== 1 && (
          <Choice
            label="How is it shared?"
            options={{ share: "By what each had", equal: "Equally" }}
            value={equally ? "equal" : "share"}
            onChange={(how) => setEqually(how === "equal")}
          />
        )}
        {extra && <Remove onRemove={() => onSave({ ...draft, extras: draft.extras.filter((other) => other.id !== extra.id) })}>Remove</Remove>}
      </View>
    </Sheet>
  );
}

/** "25/2" as 12.5 */
function asDecimal(percent: string): string {
  const [top, bottom = "1"] = percent.split("/");
  return String(Number((Number(top) / Number(bottom)).toFixed(2)));
}

/** The total printed on the bill, or what was handed over in the end. */
function AmountSheet({ view, which, onSave, onClose }: Props & { which: "total" | "paid" }) {
  const { draft } = view;
  const now = draft[which];
  const [amount, setAmount] = useState(now === null ? "" : forField(now));
  const [checked, setChecked] = useState(false);
  const paise = toPaise(amount);

  function save() {
    setChecked(true);
    if (amount.trim() && paise === undefined) return;
    return onSave({ ...draft, [which]: paise ?? null });
  }
  return (
    <Sheet title={which === "total" ? "Total on the bill" : "Amount paid in the end"} onSave={save} onClose={onClose}>
      <Field
        label="Amount"
        value={amount}
        onChange={setAmount}
        keyboard="decimal-pad"
        placeholder="₹"
        autoFocus
        problem={checked && amount.trim() && paise === undefined ? NEEDS_AMOUNT : undefined}
      />
      <Words tone={color.muted} style={{ marginTop: 12 }}>
        {which === "total"
          ? "Leave it empty to go by what the lines add up to."
          : "Any difference from the bill is shared by what each person had. Leave it empty if the bill was paid as it is."}
      </Words>
    </Sheet>
  );
}

/** Someone's share, line by line. Or a name for someone new. */
function PersonSheet({ view, person, onSave, onClose }: Props & { person?: Person }) {
  const { draft, sums } = view;
  const id = person?.id ?? newId("p", draft.people);
  const invite = useInvite();
  const toast = useToast();
  const [name, setName] = useState(person?.name ?? "");
  const [face, setFace] = useState(person?.face ?? null);
  const [checked, setChecked] = useState(false);
  const share = sums.people.find((one) => one.id === id);
  const names = lineNames(draft);
  const taken = draft.people.some((one) => one.id !== id && one.name.toLowerCase() === name.trim().toLowerCase());
  const problem = !name.trim() ? "Enter a name" : taken ? "Someone here already has that name" : undefined;

  function save() {
    setChecked(true);
    if (problem) return;
    const saved: Person = { id, name: name.trim(), face, colour: person?.colour ?? null, friend: person?.friend ?? null };
    const people = person ? draft.people.map((one) => (one.id === person.id ? saved : one)) : [...draft.people, saved];
    // Without a bill, whoever is there has a part in it
    const items = person || !draft.no_bill ? draft.items : draft.items.map((item) => ({ ...item, had: step(item.had, id, 1, item.quantity) }));
    return onSave({ ...draft, people, items });
  }

  /** Somebody new has to be a friend first, for the link to be theirs. */
  async function inviteThem() {
    if (!person) return;
    let friend = person.friend;
    const wrong = await attempt(async () => {
      friend ??= (await addFriend(person.name, person.face)).id;
    });
    if (friend) await invite({ friend });
    else toast({ text: wrong });
  }

  function remove() {
    return onSave({
      ...draft,
      people: draft.people.filter((one) => one.id !== id),
      paid_by: draft.paid_by === id ? null : draft.paid_by,
      items: draft.items.map((item) => ({ ...item, had: takeOff(item.had, id, item.quantity) })),
      // Something that was only theirs goes with them, since nobody listed means everyone
      extras: draft.extras.filter((extra) => extra.people.join() !== id).map((extra) => ({ ...extra, people: extra.people.filter((one) => one !== id) })),
    });
  }

  return (
    <Sheet title={person ? called(person) : "Add someone"} save={person ? "Save" : "Add"} onSave={save} onClose={onClose}>
      {share && (
        <View style={{ marginBottom: 24 }}>
          <Amount wide size={46}>
            {rupees(share.amount)}
          </Amount>
          {share.lines.map((line) => {
            const units = draft.items.find((item) => item.id === line.id)?.had[id];
            return (
              <View key={line.id} style={styles.line}>
                <Words size={18} style={{ flex: 1 }}>
                  {`${names[line.id] ?? ""}${units && units !== "1" ? ` ${show(units)}` : ""}`}
                </Words>
                <Amount size={18}>{rupees(line.amount)}</Amount>
              </View>
            );
          })}
          {!share.lines.length && <Words tone={color.muted}>Nothing yet.</Words>}
        </View>
      )}
      <Field label="Name" value={name} onChange={setName} maxLength={30} autoCapitalize="words" autoFocus={!person} problem={checked ? problem : undefined} />
      <PickFace person={{ id, name: name.trim() || "?", colour: person?.colour }} face={face} onPick={setFace} />
      {person && person.id !== "me" && (
        <View style={{ marginTop: 20, alignItems: "flex-start", gap: 12 }}>
          {view.knows[person.id] !== "connected" && (
            <QuietButton icon="share-2" onPress={inviteThem}>
              {`Invite ${called(person)} to PaiSay`}
            </QuietButton>
          )}
          <Remove onRemove={remove}>{`Take ${called(person)} out of this split`}</Remove>
        </View>
      )}
    </Sheet>
  );
}

function PayerSheet({ view, onSave, onClose }: Props) {
  const { draft } = view;
  const [payer, setPayer] = useState(draft.paid_by ?? "");
  return (
    <Sheet title="Who paid?" onSave={() => onSave({ ...draft, paid_by: payer || null })} onClose={onClose}>
      <Choice label="One person" options={payers(draft)} value={payer} onChange={setPayer} />
    </Sheet>
  );
}

const payers = (draft: Draft): Record<string, string> => ({
  ...Object.fromEntries(draft.people.map((person) => [person.id, called(person)])),
  "": "Not sure",
});

function PlaceSheet({ view, onSave, onClose }: Props) {
  const [place, setPlace] = useState(view.draft.place);
  return (
    <Sheet title="Where was this?" onSave={() => onSave({ ...view.draft, place: place.trim() })} onClose={onClose}>
      <Field label="Name of the place" value={place} onChange={setPlace} maxLength={80} autoFocus />
    </Sheet>
  );
}

/** Everything about an expense that has no bill, besides who was in it. */
function ToldSheet({ view, onSave, onClose }: Props) {
  const { draft } = view;
  const [item] = draft.items;
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item?.amount ? forField(item.amount) : "");
  const [category, setCategory] = useState(draft.category);
  const [day, setDay] = useState(view.day);
  const [payer, setPayer] = useState(draft.paid_by ?? "");
  const [group, setGroup] = useState(draft.group ?? "");
  const [groups, setGroups] = useState<Group[]>(view.group ? [view.group] : []);
  const [checked, setChecked] = useState(false);
  const paise = toPaise(amount);
  useEffect(() => {
    getHome().then((home) => setGroups(home.groups), () => undefined);
  }, []);

  function save() {
    setChecked(true);
    if (!name.trim() || !paise) return;
    const everyone = Object.fromEntries(draft.people.map((person) => [person.id, `1/${draft.people.length}`]));
    const saved: Item = { ...(item ?? { id: "i1", quantity: 1, had: everyone, pieces: {}, fixed: {} }), name: name.trim(), amount: paise };
    return onSave({ ...draft, items: [saved], category, day: day === view.day ? draft.day : day, paid_by: payer || null, group: group || null });
  }

  const now = today();
  const days = Object.fromEntries([...new Set([0, 1, 2, 3, 4].map((ago) => before(now, ago)).concat(view.day))].map((one) => [one, dayName(one, now)]));
  return (
    <Sheet title="Change it" onSave={save} onClose={onClose}>
      <View style={[styles.fields, { marginTop: 0 }]}>
        <Field label="What was it?" value={name} onChange={setName} maxLength={80} problem={checked && !name.trim() ? "Give it a name" : undefined} />
        <Field label="Amount" value={amount} onChange={setAmount} keyboard="decimal-pad" placeholder="₹" problem={checked && !paise ? NEEDS_AMOUNT : undefined} />
        {draft.people.length > 1 && <Choice label="Who paid?" options={payers(draft)} value={payer} onChange={setPayer} />}
        <Choice label="When" options={days} value={day} onChange={setDay} />
        {groups.length > 0 && (
          <Choice label="Group" options={{ "": "None", ...Object.fromEntries(groups.map((one) => [one.id, one.name])) }} value={group} onChange={setGroup} />
        )}
        <Choice<Category> label="Kind" options={categoryNames} value={category} onChange={setCategory} />
      </View>
    </Sheet>
  );
}

function dayName(day: string, now: string): string {
  return day === now ? "Today" : day === before(now, 1) ? "Yesterday" : onDay(day);
}

const styles = themed(() => ({
  fields: { gap: 18, marginTop: 24 },
  pair: { flexDirection: "row", gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  line: { flexDirection: "row", gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderStyle: "dashed", borderColor: color.tear },
}));
