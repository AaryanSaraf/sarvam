import { Minus, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { quietButton } from "../components/buttons";
import { Face, faceNames, type FaceName } from "../components/Face";
import { Choice, Field, pill, type Saving, Sheet, useFinish } from "../components/Sheet";
import { forField, rupees, toPaise } from "../money";
import { type Draft, type Extra, type ExtraKind, type Item, newId, type Person, type View } from "./api";
import { called, lineNames } from "./names";
import { type Had, left, shareEqually, show, step, takeOff } from "./units";

type Props = { view: View; onSave: (draft: Draft) => Saving; onClose: () => void };

const NEEDS_AMOUNT = "Enter an amount, like 240 or 99.50";

/** What a line says, and once the bill is checked, who had it. */
export function ItemSheet({ view, item, onSave, onClose }: Props & { item?: Item }) {
  const { draft, stage } = view;
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1));
  const [amount, setAmount] = useState(item ? forField(item.amount) : "");
  const [people, setPeople] = useState(draft.people);
  const [had, setHad] = useState(item?.had ?? {});
  const [newcomer, setNewcomer] = useState("");
  const [checked, setChecked] = useState(false);

  const count = /^\d{1,3}$/.test(quantity.trim()) ? Number(quantity) : 0;
  const paise = toPaise(amount);

  /** With whoever's name is typed in, even if they haven't tapped Add. */
  function withNewcomer(): { people: Person[]; had: Had } {
    const typed = newcomer.trim();
    if (!typed) return { people, had };
    const known = people.find((person) => person.name.toLowerCase() === typed.toLowerCase());
    const person = known ?? { id: newId("p", people), name: typed, face: null };
    return { people: known ? people : [...people, person], had: step(had, person.id, 1, count || 1) };
  }

  function addNewcomer() {
    const added = withNewcomer();
    setPeople(added.people);
    setHad(added.had);
    setNewcomer("");
  }

  function save() {
    setChecked(true);
    if (!name.trim() || !count || paise === undefined) return;
    const { people, had } = withNewcomer();
    const saved = { id: item?.id ?? newId("i", draft.items), name: name.trim(), quantity: count, amount: paise, had };
    const items = item ? draft.items.map((other) => (other.id === item.id ? saved : other)) : [...draft.items, saved];
    return onSave({ ...draft, people, items });
  }

  return (
    <Sheet title={item?.name ?? "Add a dish"} onSave={save} onClose={onClose}>
      <div className="space-y-6">
        {stage === "split" && (
          <WhoHadIt quantity={count || 1} people={people} had={had} onHad={setHad}>
            <div className="mt-3 flex items-end gap-2">
              <Field
                className="flex-1"
                label="Someone else’s name"
                value={newcomer}
                onChange={setNewcomer}
                onEnter={addNewcomer}
                maxLength={30}
              />
              <button type="button" onClick={addNewcomer} disabled={!newcomer.trim()} className={quietButton}>
                Add
              </button>
            </div>
          </WhoHadIt>
        )}
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <Field
            className="col-span-2"
            label="Dish"
            value={name}
            onChange={setName}
            maxLength={80}
            autoFocus={!item}
            problem={checked && !name.trim() ? "Give it a name" : undefined}
          />
          <Field
            label="Quantity"
            value={quantity}
            onChange={setQuantity}
            inputMode="numeric"
            problem={checked && !count ? "1 or more" : undefined}
          />
          <Field
            label={count > 1 ? `Price for all ${count}` : "Price"}
            value={amount}
            onChange={setAmount}
            inputMode="decimal"
            placeholder="₹"
            problem={checked && paise === undefined ? NEEDS_AMOUNT : undefined}
          />
        </div>
        {item && (
          <Remove onRemove={() => onSave({ ...draft, items: draft.items.filter((other) => other.id !== item.id) })}>
            Remove from the bill
          </Remove>
        )}
      </div>
    </Sheet>
  );
}

function WhoHadIt({
  quantity,
  people,
  had,
  onHad,
  children,
}: {
  quantity: number;
  people: Person[];
  had: Had;
  onHad: (had: Had) => void;
  children: ReactNode;
}) {
  const having = people.filter((person) => had[person.id]).map((person) => person.id);
  const remaining = left(had, quantity);
  const isOver = remaining.startsWith("-");

  return (
    <section aria-label="Who had it">
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onHad(shareEqually(people.map((p) => p.id), quantity))} className={quietButton}>
          Everyone equally
        </button>
        {quantity > 1 && having.length > 1 && having.length < people.length && (
          <button type="button" onClick={() => onHad(shareEqually(having, quantity))} className={quietButton}>
            These {having.length} equally
          </button>
        )}
        {having.length > 0 && (
          <button type="button" onClick={() => onHad({})} className={quietButton}>
            Nobody
          </button>
        )}
      </div>
      <ul>
        {people.map((person) => {
          const units = had[person.id];
          return (
            <li key={person.id} className="flex min-h-14 items-center gap-1 border-b border-line">
              <Face person={person} className="mr-2 size-8" />
              <span className={`min-w-0 flex-1 truncate text-lg ${units ? "font-semibold" : "text-muted"}`}>{called(person)}</span>
              <button
                type="button"
                onClick={() => onHad(step(had, person.id, -1, quantity))}
                disabled={!units}
                aria-label={`Less for ${called(person)}`}
                className={stepper}
              >
                <Minus className="size-5" aria-hidden="true" />
              </button>
              <output className="w-14 text-center text-lg font-medium tabular-nums" aria-label={`${called(person)} had`}>
                {units ? show(units) : "0"}
              </output>
              <button
                type="button"
                onClick={() => onHad(step(had, person.id, 1, quantity))}
                aria-label={`More for ${called(person)}`}
                className={stepper}
              >
                <Plus className="size-5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className={`mt-2 ${isOver ? "text-money-owed" : "text-muted"}`}>
        {isOver
          ? `That’s ${show(remaining.slice(1))} more than the bill has.`
          : remaining === "0"
            ? "None left."
            : `${quantity === 1 && !having.length ? "Nobody has it" : `${show(remaining)} of ${quantity} left`}.`}
      </p>
      {children}
    </section>
  );
}

const kinds: Record<ExtraKind, string> = { discount: "Discount", cashback: "Cashback", tip: "Tip", charge: "Extra charge" };

/** Tax, a discount, a tip or cashback. */
export function ExtraSheet({ view, extra, onSave, onClose }: Props & { extra?: Extra }) {
  const { draft, stage } = view;
  const [kind, setKind] = useState<ExtraKind>(extra?.kind ?? (stage === "check" ? "charge" : "discount"));
  const [name, setName] = useState(extra?.name ?? "");
  const [unit, setUnit] = useState<"rupees" | "percent">(extra?.percent ? "percent" : "rupees");
  const [size, setSize] = useState(extra ? (extra.percent ? show100(extra.percent) : forField(extra.amount ?? 0)) : "");
  const [upTo, setUpTo] = useState(extra?.up_to ? forField(extra.up_to) : "");
  const [people, setPeople] = useState(extra?.people ?? []);
  const [equally, setEqually] = useState(extra?.equally ?? false);
  const [checked, setChecked] = useState(false);

  const amount = toPaise(size);
  const percent = /^\d{1,3}(\.\d+)?$/.test(size.trim()) && Number(size) > 0 && Number(size) <= 100;
  const limit = upTo.trim() ? toPaise(upTo) : null;
  const sizeProblem =
    unit === "percent" ? (percent ? undefined : "Enter a number up to 100") : amount === undefined ? NEEDS_AMOUNT : undefined;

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
      <div className="space-y-5">
        <Choice label="What is it?" options={options} value={kind} onChange={setKind} />
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={unit === "percent" ? "Percent" : "Amount"}
            value={size}
            onChange={setSize}
            inputMode="decimal"
            placeholder={unit === "percent" ? "%" : "₹"}
            problem={checked ? sizeProblem : undefined}
          />
          <Choice label="In" options={{ rupees: "₹", percent: "%" }} value={unit} onChange={setUnit} />
          {unit === "percent" && (
            <Field
              className="col-span-2"
              label="Up to (optional)"
              value={upTo}
              onChange={setUpTo}
              inputMode="decimal"
              placeholder="₹"
              problem={checked && limit === undefined ? NEEDS_AMOUNT : undefined}
            />
          )}
          <Field className="col-span-2" label="Name (optional)" value={name} onChange={setName} maxLength={80} placeholder={options[kind]} />
        </div>
        {stage === "split" && (
          <>
            <fieldset>
              <legend className="mb-1.5 text-muted">Who does it count for?</legend>
              <div className="flex flex-wrap gap-2">
                <label className={pill}>
                  <input type="checkbox" checked={!people.length} onChange={() => setPeople([])} className="sr-only" />
                  Everyone
                </label>
                {draft.people.map((person) => (
                  <label key={person.id} className={pill}>
                    <input
                      type="checkbox"
                      checked={people.includes(person.id)}
                      onChange={(event) =>
                        setPeople(event.target.checked ? [...people, person.id] : people.filter((id) => id !== person.id))
                      }
                      className="sr-only"
                    />
                    {called(person)}
                  </label>
                ))}
              </div>
            </fieldset>
            {people.length !== 1 && (
              <Choice
                label="How is it shared?"
                options={{ share: "By what each had", equal: "Equally" }}
                value={equally ? "equal" : "share"}
                onChange={(how) => setEqually(how === "equal")}
              />
            )}
          </>
        )}
        {extra && (
          <Remove onRemove={() => onSave({ ...draft, extras: draft.extras.filter((other) => other.id !== extra.id) })}>
            Remove
          </Remove>
        )}
      </div>
    </Sheet>
  );
}

/** "25/2" as 12.5 */
function show100(percent: string): string {
  const [top, bottom = "1"] = percent.split("/");
  return String(Number((Number(top) / Number(bottom)).toFixed(2)));
}

/** The total printed on the bill, or what was handed over in the end. */
export function AmountSheet({ view, which, onSave, onClose }: Props & { which: "total" | "paid" }) {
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
        inputMode="decimal"
        placeholder="₹"
        autoFocus
        problem={checked && amount.trim() && paise === undefined ? NEEDS_AMOUNT : undefined}
      />
      <p className="mt-3 text-muted">
        {which === "total"
          ? "Leave it empty to go by what the lines add up to."
          : "Any difference from the bill is shared by what each person had. Leave it empty if the bill was paid as it is."}
      </p>
    </Sheet>
  );
}

/** Someone's share, line by line. Or a name for someone new. */
export function PersonSheet({ view, person, onSave, onClose }: Props & { person?: Person }) {
  const { draft, sums } = view;
  const id = person?.id ?? newId("p", draft.people);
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
    const saved = { id, name: name.trim(), face };
    const people = person ? draft.people.map((one) => (one.id === person.id ? saved : one)) : [...draft.people, saved];
    return onSave({ ...draft, people });
  }

  function remove() {
    return onSave({
      ...draft,
      people: draft.people.filter((one) => one.id !== id),
      paid_by: draft.paid_by === id ? null : draft.paid_by,
      items: draft.items.map((item) => ({ ...item, had: takeOff(item.had, id, item.quantity) })),
      // Something that was only theirs goes with them, since nobody listed means everyone
      extras: draft.extras
        .filter((extra) => extra.people.join() !== id)
        .map((extra) => ({ ...extra, people: extra.people.filter((one) => one !== id) })),
    });
  }

  return (
    <Sheet title={person ? called(person) : "Add someone"} save={person ? "Save" : "Add"} onSave={save} onClose={onClose}>
      {share && (
        <div className="mb-6">
          <p className="amount text-[min(3rem,13vw)]/none">{rupees(share.amount)}</p>
          <ul className="mt-4">
            {share.lines.map((line) => {
              const units = draft.items.find((item) => item.id === line.id)?.had[id];
              return (
                <li key={line.id} className="flex gap-3 border-b border-dashed border-tear py-2.5 text-lg/6">
                  <span className="min-w-0 flex-1 break-words">
                    {names[line.id]} {units && units !== "1" && <span className="text-muted">{show(units)}</span>}
                  </span>
                  <span className="font-semibold tabular-nums">{rupees(line.amount)}</span>
                </li>
              );
            })}
          </ul>
          {!share.lines.length && <p className="text-muted">Nothing yet.</p>}
        </div>
      )}
      <Field
        label="Name"
        value={name}
        onChange={setName}
        maxLength={30}
        autoFocus={!person}
        problem={checked ? problem : undefined}
      />
      <PickFace person={{ id, name: name.trim() || "?" }} face={face} onPick={setFace} />
      {person && draft.people.length > 1 && (
        <div className="mt-6">
          <Remove onRemove={remove}>Take {called(person)} out of this split</Remove>
        </div>
      )}
    </Sheet>
  );
}

/** Their initial, or one of our portraits. It's always picked, never guessed from the name. */
function PickFace({
  person,
  face,
  onPick,
}: {
  person: { id: string; name: string };
  face: FaceName | null;
  onPick: (face: FaceName | null) => void;
}) {
  const group = useId();
  const options = [null, ...(Object.keys(faceNames) as FaceName[])];
  return (
    <fieldset className="mt-5">
      <legend className="mb-2 text-muted">Picture</legend>
      <div className="flex flex-wrap justify-between gap-y-2">
        {options.map((option) => (
          <label
            key={option}
            title={option ? faceNames[option] : "Initial"}
            className="cursor-pointer rounded-full p-0.75 ring-text has-checked:ring-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name={group}
              aria-label={option ? faceNames[option] : "Initial"}
              checked={face === option}
              onChange={() => onPick(option)}
              className="sr-only"
            />
            <Face person={{ ...person, face: option }} className="size-11" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PayerSheet({ view, onSave, onClose }: Props) {
  const { draft } = view;
  const [payer, setPayer] = useState(draft.paid_by ?? "");
  const people = Object.fromEntries(draft.people.map((person) => [person.id, called(person)]));
  return (
    <Sheet title="Who paid the bill?" onSave={() => onSave({ ...draft, paid_by: payer || null })} onClose={onClose}>
      <Choice label="One person" options={{ ...people, "": "Not sure" }} value={payer} onChange={setPayer} />
    </Sheet>
  );
}

export function PlaceSheet({ view, onSave, onClose }: Props) {
  const [place, setPlace] = useState(view.draft.place);
  return (
    <Sheet title="Where was this?" onSave={() => onSave({ ...view.draft, place: place.trim() })} onClose={onClose}>
      <Field label="Name of the place" value={place} onChange={setPlace} maxLength={80} autoFocus />
    </Sheet>
  );
}

function Remove({ onRemove, children }: { onRemove: () => Saving; children: ReactNode }) {
  const finish = useFinish();
  return (
    <button type="button" onClick={() => finish(onRemove())} className="flex h-11 items-center gap-2 font-medium text-money-owed hover:underline active:opacity-60">
      <Trash2 className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {children}
    </button>
  );
}

const stepper =
  "flex size-11 items-center justify-center rounded-full bg-raised hover:bg-line active:bg-tear disabled:bg-transparent disabled:text-muted";
