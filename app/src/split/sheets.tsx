import { useEffect, useState } from "react";
import { View } from "react-native";
import { dayChoices, payers, withoutPerson } from "@shared/edits";
import { useAmountForm, useExtraForm, useItemForm, usePersonForm, useToldForm } from "@shared/forms";
import { rupees } from "@shared/money";
import { called, categoryNames, lineNames } from "@shared/names";
import { show } from "@shared/units";

import { useInvite } from "../invite";
import { addFriend, attempt, type Category, type Draft, type Extra, getHome, type Group, type Item, type Person, type View as Split } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { QuietButton } from "../ui/buttons";
import { Choice, Field, PickFace, Pill, Remove, WhoHadIt } from "../ui/forms";
import { type Saving, Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { Amount, Words } from "../ui/Words";
import type { Opened } from "./Bill";

type Props = { view: Split; onSave: (draft: Draft) => Saving; onClose: () => void };

/** Saves what a form came to, or leaves it open while something's still missing. */
const saving = (form: { changed: () => Draft | undefined }, onSave: Props["onSave"]) => () => {
  const draft = form.changed();
  return draft && onSave(draft);
};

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
  const { problems, removed, ...form } = useItemForm(draft, item);
  return (
    <Sheet title={draft.no_bill ? "Everyone’s part" : (item?.name ?? "Add a dish")} onSave={saving(form, onSave)} onClose={onClose}>
      {stage === "split" && (
        <WhoHadIt
          quantity={form.count}
          people={form.people}
          had={form.had}
          onChange={(people, had) => form.setShared({ people, had })}
        />
      )}
      {!draft.no_bill && (
        <View style={[styles.fields, stage === "check" && { marginTop: 0 }]}>
          <Field label="Dish" value={form.name} onChange={form.setName} maxLength={80} autoFocus={!item} problem={problems.name} />
          <View style={styles.pair}>
            <Field style={{ width: 88 }} label="Quantity" value={form.quantity} onChange={form.setQuantity} keyboard="number-pad" problem={problems.quantity} />
            <Field
              style={{ flex: 1 }}
              label={form.priceLabel}
              value={form.amount}
              onChange={form.setAmount}
              keyboard="decimal-pad"
              placeholder="₹"
              problem={problems.amount}
            />
          </View>
        </View>
      )}
      {removed && <Remove onRemove={() => onSave(removed())}>Remove from the bill</Remove>}
    </Sheet>
  );
}

/** Tax, a discount, a tip or cashback. */
function ExtraSheet({ view, extra, onSave, onClose }: Props & { extra?: Extra }) {
  const { problems, removed, ...form } = useExtraForm(view, extra);
  return (
    <Sheet title={form.title} onSave={saving(form, onSave)} onClose={onClose}>
      <View style={[styles.fields, { marginTop: 0 }]}>
        <Choice label="What is it?" options={form.options} value={form.kind} onChange={form.setKind} />
        <View style={styles.pair}>
          <Field
            style={{ flex: 1 }}
            label={form.isPercent ? "Percent" : "Amount"}
            value={form.size}
            onChange={form.setSize}
            keyboard="decimal-pad"
            placeholder={form.isPercent ? "%" : "₹"}
            problem={problems.size}
          />
          <Choice label="In" options={{ rupees: "₹", percent: "%" }} value={form.unit} onChange={form.setUnit} />
        </View>
        {form.isPercent && (
          <Field
            label="Up to (optional)"
            value={form.upTo}
            onChange={form.setUpTo}
            keyboard="decimal-pad"
            placeholder="₹"
            problem={problems.upTo}
          />
        )}
        <Field label="Name (optional)" value={form.name} onChange={form.setName} maxLength={80} placeholder={form.options[form.kind]} />
        {view.stage === "split" && (
          <View>
            <Words tone={color.muted} style={{ marginBottom: 6 }}>
              Who does it count for?
            </Words>
            <View style={styles.wrap}>
              <Pill many chosen={!form.people.length} onPress={() => form.setPeople([])}>
                Everyone
              </Pill>
              {view.draft.people.map((person) => (
                <Pill
                  key={person.id}
                  many
                  chosen={form.people.includes(person.id)}
                  onPress={() => form.toggle(person.id)}
                >
                  {called(person)}
                </Pill>
              ))}
            </View>
          </View>
        )}
        {view.stage === "split" && form.people.length !== 1 && (
          <Choice
            label="How is it shared?"
            options={{ share: "By what each had", equal: "Equally" }}
            value={form.how}
            onChange={form.setHow}
          />
        )}
        {removed && <Remove onRemove={() => onSave(removed())}>Remove</Remove>}
      </View>
    </Sheet>
  );
}

/** The total printed on the bill, or what was handed over in the end. */
function AmountSheet({ view, which, onSave, onClose }: Props & { which: "total" | "paid" }) {
  const form = useAmountForm(view.draft, which);
  return (
    <Sheet title={form.title} onSave={saving(form, onSave)} onClose={onClose}>
      <Field
        label="Amount"
        value={form.amount}
        onChange={form.setAmount}
        keyboard="decimal-pad"
        placeholder="₹"
        autoFocus
        problem={form.problem}
      />
      <Words tone={color.muted} style={{ marginTop: 12 }}>
        {form.help}
      </Words>
    </Sheet>
  );
}

/** Someone's share, line by line. Or a name for someone new. */
function PersonSheet({ view, person, onSave, onClose }: Props & { person?: Person }) {
  const { draft, sums } = view;
  const invite = useInvite();
  const toast = useToast();
  const { id, ...form } = usePersonForm(draft, person);
  const share = sums.people.find((one) => one.id === id);
  const names = lineNames(draft);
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

  return (
    <Sheet title={person ? called(person) : "Add someone"} save={person ? "Save" : "Add"} onSave={saving(form, onSave)} onClose={onClose}>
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
      <Field label="Name" value={form.name} onChange={form.setName} maxLength={30} autoCapitalize="words" autoFocus={!person} problem={form.problem} />
      <PickFace person={form.looks} face={form.face} onPick={form.setFace} />
      {person && person.id !== "me" && (
        <View style={{ marginTop: 20, alignItems: "flex-start", gap: 12 }}>
          {view.knows[person.id] !== "connected" && (
            <QuietButton icon="share-2" onPress={inviteThem}>
              {`Invite ${called(person)} to PaiSay`}
            </QuietButton>
          )}
          <Remove onRemove={() => onSave(withoutPerson(draft, id))}>{`Take ${called(person)} out of this split`}</Remove>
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
  const { problems, ...form } = useToldForm(view);
  const [groups, setGroups] = useState<Group[]>(view.group ? [view.group] : []);
  useEffect(() => {
    getHome().then((home) => setGroups(home.groups), () => undefined);
  }, []);
  return (
    <Sheet title="Change it" onSave={saving(form, onSave)} onClose={onClose}>
      <View style={[styles.fields, { marginTop: 0 }]}>
        <Field label="What was it?" value={form.name} onChange={form.setName} maxLength={80} problem={problems.name} />
        <Field label="Amount" value={form.amount} onChange={form.setAmount} keyboard="decimal-pad" placeholder="₹" problem={problems.amount} />
        {draft.people.length > 1 && <Choice label="Who paid?" options={payers(draft)} value={form.payer} onChange={form.setPayer} />}
        <Choice label="When" options={dayChoices(view.day)} value={form.day} onChange={form.setDay} />
        {groups.length > 0 && (
          <Choice label="Group" options={{ "": "None", ...Object.fromEntries(groups.map((one) => [one.id, one.name])) }} value={form.group} onChange={form.setGroup} />
        )}
        <Choice<Category> label="Kind" options={categoryNames} value={form.category} onChange={form.setCategory} />
      </View>
    </Sheet>
  );
}

const styles = themed(() => ({
  fields: { gap: 18, marginTop: 24 },
  pair: { flexDirection: "row", gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  line: { flexDirection: "row", gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderStyle: "dashed", borderColor: color.tear },
}));
