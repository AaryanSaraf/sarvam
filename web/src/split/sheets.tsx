import { Share2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { dayChoices, payers, withoutPerson } from "@shared/edits";
import { useAmountForm, useExtraForm, useItemForm, usePersonForm, useToldForm } from "@shared/forms";
import { rupees } from "@shared/money";
import { called, categoryNames, lineNames } from "@shared/names";
import { addFriend, attempt, type Category, type Draft, type Extra, type Item, type Person, type View } from "@shared/server";
import { show } from "@shared/units";

import { useInvite } from "../home/useInvite";
import { useHome } from "../ledger";
import { BigAmount } from "../ui/Amount";
import { QuietButton } from "../ui/buttons";
import { Choice, Field, Pick, PickFace, Remove, WhoHadIt } from "../ui/forms";
import { useNotices } from "../ui/notices";
import { type Saving, Sheet } from "../ui/Sheet";
import type { Opened } from "./Bill";

type Props = { view: View; onSave: (draft: Draft) => Saving; onClose: () => void };

/** Saves what a form came to, or leaves it open while something's still missing. */
const saving = (form: { changed: () => Draft | undefined }, onSave: Props["onSave"]) => () => {
  const draft = form.changed();
  return draft && onSave(draft);
};

/** Whatever they opened, to be fixed by hand. */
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

const Fields = ({ children }: { children: ReactNode }) => <div className="space-y-4.5">{children}</div>;

/** What a line says, and once the bill is checked, who had it. */
function ItemSheet({ view, item, onSave, onClose }: Props & { item?: Item }) {
  const { draft, stage } = view;
  const { problems, removed, ...form } = useItemForm(draft, item);
  return (
    <Sheet title={draft.no_bill ? "Everyone’s part" : (item?.name ?? "Add a dish")} onSave={saving(form, onSave)} onClose={onClose}>
      <div className="space-y-6">
        {stage === "split" && (
          <WhoHadIt
            quantity={form.count}
            people={form.people}
            had={form.had}
            onChange={(people, had) => form.setShared({ people, had })}
          />
        )}
        {!draft.no_bill && (
          <div className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-4.5">
            <Field
              className="col-span-2"
              label="Dish"
              value={form.name}
              onChange={form.setName}
              maxLength={80}
              autoFocus={!item}
              problem={problems.name}
            />
            <Field label="Quantity" value={form.quantity} onChange={form.setQuantity} inputMode="numeric" problem={problems.quantity} />
            <Field
              label={form.priceLabel}
              value={form.amount}
              onChange={form.setAmount}
              inputMode="decimal"
              placeholder="₹"
              problem={problems.amount}
            />
          </div>
        )}
        {removed && <Remove onRemove={() => onSave(removed())}>Remove from the bill</Remove>}
      </div>
    </Sheet>
  );
}

/** Tax, a discount, a tip or cashback. */
function ExtraSheet({ view, extra, onSave, onClose }: Props & { extra?: Extra }) {
  const { problems, removed, ...form } = useExtraForm(view, extra);
  return (
    <Sheet title={form.title} onSave={saving(form, onSave)} onClose={onClose}>
      <Fields>
        <Choice label="What is it?" options={form.options} value={form.kind} onChange={form.setKind} />
        <div className="flex items-start gap-3">
          <Field
            className="flex-1"
            label={form.isPercent ? "Percent" : "Amount"}
            value={form.size}
            onChange={form.setSize}
            inputMode="decimal"
            placeholder={form.isPercent ? "%" : "₹"}
            problem={problems.size}
          />
          <Choice label="In" options={{ rupees: "₹", percent: "%" }} value={form.unit} onChange={form.setUnit} />
        </div>
        {form.isPercent && (
          <Field
            label="Up to (optional)"
            value={form.upTo}
            onChange={form.setUpTo}
            inputMode="decimal"
            placeholder="₹"
            problem={problems.upTo}
          />
        )}
        <Field label="Name (optional)" value={form.name} onChange={form.setName} maxLength={80} placeholder={form.options[form.kind]} />
        {view.stage === "split" && (
          <fieldset>
            <legend className="mb-1.5 text-muted">Who does it count for?</legend>
            <div className="flex flex-wrap gap-2">
              <Pick chosen={!form.people.length} onChange={() => form.setPeople([])}>
                Everyone
              </Pick>
              {view.draft.people.map((person) => (
                <Pick key={person.id} chosen={form.people.includes(person.id)} onChange={() => form.toggle(person.id)}>
                  {called(person)}
                </Pick>
              ))}
            </div>
          </fieldset>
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
      </Fields>
    </Sheet>
  );
}

/** The total printed on the bill, or what was handed over in the end. */
function AmountSheet({ view, which, onSave, onClose }: Props & { which: "total" | "paid" }) {
  const form = useAmountForm(view.draft, which);
  return (
    <Sheet title={form.title} onSave={saving(form, onSave)} onClose={onClose}>
      <Field label="Amount" value={form.amount} onChange={form.setAmount} inputMode="decimal" placeholder="₹" autoFocus problem={form.problem} />
      <p className="mt-3 text-pretty text-muted">
        {form.help}
      </p>
    </Sheet>
  );
}

/** Someone's share, line by line. Or a name for someone new. */
function PersonSheet({ view, person, onSave, onClose }: Props & { person?: Person }) {
  const { draft, sums } = view;
  const invite = useInvite();
  const { toast } = useNotices();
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
        <div className="mb-6">
          <BigAmount paise={share.amount} size="large" />
          <ul>
            {share.lines.map((line) => {
              const units = draft.items.find((item) => item.id === line.id)?.had[id];
              return (
                <li key={line.id} className="flex gap-3 border-b border-dashed border-tear py-2.5 text-lg/6">
                  <span className="min-w-0 flex-1 break-words">
                    {names[line.id]}
                    {units && units !== "1" && ` ${show(units)}`}
                  </span>
                  <span className="amount">{rupees(line.amount)}</span>
                </li>
              );
            })}
          </ul>
          {!share.lines.length && <p className="text-muted">Nothing yet.</p>}
        </div>
      )}
      <Field label="Name" value={form.name} onChange={form.setName} maxLength={30} autoCapitalize="words" autoFocus={!person} problem={form.problem} />
      <PickFace person={form.looks} face={form.face} onPick={form.setFace} />
      {person && person.id !== "me" && (
        <div className="mt-5 flex flex-col items-start gap-3">
          {view.knows[person.id] !== "connected" && (
            <QuietButton icon={Share2} onClick={inviteThem}>
              Invite {called(person)} to PaiSay
            </QuietButton>
          )}
          <Remove onRemove={() => onSave(withoutPerson(draft, id))}>Take {called(person)} out of this split</Remove>
        </div>
      )}
    </Sheet>
  );
}

function PayerSheet({ view: { draft }, onSave, onClose }: Props) {
  const [payer, setPayer] = useState(draft.paid_by ?? "");
  return (
    <Sheet title="Who paid?" onSave={() => onSave({ ...draft, paid_by: payer || null })} onClose={onClose}>
      <Choice label="One person" options={payers(draft)} value={payer} onChange={setPayer} />
    </Sheet>
  );
}

function PlaceSheet({ view: { draft }, onSave, onClose }: Props) {
  const [place, setPlace] = useState(draft.place);
  return (
    <Sheet title="Where was this?" onSave={() => onSave({ ...draft, place: place.trim() })} onClose={onClose}>
      <Field label="Name of the place" value={place} onChange={setPlace} maxLength={80} autoFocus />
    </Sheet>
  );
}

/** Everything about an expense that has no bill, besides who was in it. */
function ToldSheet({ view, onSave, onClose }: Props) {
  const { draft } = view;
  const { groups } = useHome();
  const { problems, ...form } = useToldForm(view);
  return (
    <Sheet title="Change it" onSave={saving(form, onSave)} onClose={onClose}>
      <Fields>
        <Field label="What was it?" value={form.name} onChange={form.setName} maxLength={80} problem={problems.name} />
        <Field label="Amount" value={form.amount} onChange={form.setAmount} inputMode="decimal" placeholder="₹" problem={problems.amount} />
        {draft.people.length > 1 && <Choice label="Who paid?" options={payers(draft)} value={form.payer} onChange={form.setPayer} />}
        <Choice label="When" options={dayChoices(view.day)} value={form.day} onChange={form.setDay} />
        {groups.length > 0 && <Choice label="Group" options={{ "": "None", ...Object.fromEntries(groups.map((one) => [one.id, one.name])) }} value={form.group} onChange={form.setGroup} />}
        <Choice<Category> label="Kind" options={categoryNames} value={form.category} onChange={form.setCategory} />
      </Fields>
    </Sheet>
  );
}
