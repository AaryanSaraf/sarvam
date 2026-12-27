import { Minus, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useId } from "react";
import { useWhoHadIt } from "@shared/forms";
import { called, faceNames } from "@shared/names";
import type { FaceName, Person } from "@shared/server";
import { type Had, show } from "@shared/units";

import { QuietButton } from "./buttons";
import { Face, type Someone } from "./Face";
import { type Saving, useFinish } from "./Sheet";

export function Field({
  label,
  value,
  onChange,
  problem,
  autoFocus,
  onEnter,
  className,
  ...input
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem?: string;
  autoFocus?: boolean;
  /** Instead of saving the whole form. */
  onEnter?: () => void;
  onBlur?: () => void;
  inputMode?: "decimal" | "numeric" | "email";
  autoCapitalize?: "none" | "words" | "sentences";
  spellCheck?: boolean;
  maxLength?: number;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-muted">
        {label}
      </label>
      <input
        {...input}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!onEnter || event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onEnter();
        }}
        autoComplete="off"
        data-autofocus={autoFocus || undefined}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        className="h-12 w-full min-w-0 rounded-xl bg-raised px-4 text-lg placeholder:text-muted aria-invalid:outline-2 aria-invalid:outline-money-owed"
      />
      {problem && (
        <p id={`${id}-problem`} className="mt-1.5 text-money-owed">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Pick one of a few. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Partial<Record<T, string>>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(options) as [T, string][]).map(([option, shown]) => (
          <label key={option} className={pill}>
            <input
              type="radio"
              name={name}
              checked={option === value}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {shown}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A label around a radio button or checkbox. */
export const pill =
  "flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-full bg-raised px-4 pt-0.5 font-medium active:bg-tear has-checked:bg-text has-checked:text-background has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus";

/** One of several that can be picked together. */
export function Pick({ children, chosen, onChange }: { children: ReactNode; chosen: boolean; onChange: (chosen: boolean) => void }) {
  return (
    <label className={pill}>
      <input type="checkbox" checked={chosen} onChange={(event) => onChange(event.target.checked)} className="sr-only" />
      {children}
    </label>
  );
}

/** Their initial, or one of our portraits. It's always picked, never guessed from the name. */
export function PickFace({ person, face, onPick }: { person: Someone; face: FaceName | null; onPick: (face: FaceName | null) => void }) {
  const group = useId();
  const options = [null, ...(Object.keys(faceNames) as FaceName[])];
  return (
    <fieldset className="mt-5">
      <legend className="mb-2 text-muted">Picture</legend>
      <div className="flex flex-wrap justify-between gap-y-2 pb-1.5">
        {options.map((option) => {
          const name = option ? faceNames[option] : "Initial";
          return (
            <label
              key={option}
              title={name}
              className="cursor-pointer rounded-full p-0.75 ring-text hover:bg-raised has-checked:ring-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
            >
              <input type="radio" name={group} aria-label={name} checked={face === option} onChange={() => onPick(option)} className="sr-only" />
              <Face person={{ ...person, face: option }} className="size-11" />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Who had it, and how much of it. */
export function WhoHadIt({
  quantity,
  people,
  had,
  onChange,
}: {
  quantity: number;
  people: Person[];
  had: Had;
  onChange: (people: Person[], had: Had) => void;
}) {
  const who = useWhoHadIt(quantity, people, had, onChange);
  return (
    <section aria-label="Who had it">
      <div className="mb-2 flex flex-wrap gap-2">
        <QuietButton onClick={who.everyoneEqually}>Everyone equally</QuietButton>
        {who.some > 0 && <QuietButton onClick={who.someEqually}>These {who.some} equally</QuietButton>}
        {who.hasAny && <QuietButton onClick={who.nobody}>Nobody</QuietButton>}
      </div>
      <ul>
        {people.map((person) => {
          const units = had[person.id];
          const name = called(person);
          return (
            <li key={person.id} className="flex min-h-14 items-center gap-1 border-b border-line">
              <Face person={person} className="mr-2 size-8" />
              <span className={`min-w-0 flex-1 truncate text-lg ${units ? "font-semibold" : "text-muted"}`}>{name}</span>
              <button type="button" onClick={() => who.give(person.id, -1)} disabled={!units} aria-label={`Less for ${name}`} className={stepper}>
                <Minus className="size-5" aria-hidden="true" />
              </button>
              <output className="w-14 text-center text-lg font-medium tabular-nums" aria-label={`${name} had`}>
                {units ? show(units) : "0"}
              </output>
              <button type="button" onClick={() => who.give(person.id, 1)} aria-label={`More for ${name}`} className={stepper}>
                <Plus className="size-5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className={`mt-2 ${who.isOver ? "text-money-owed" : "text-muted"}`}>
        {who.about}
      </p>
      <AddName label="Someone else’s name" value={who.newcomer} onChange={who.setNewcomer} onAdd={who.add} />
    </section>
  );
}

const stepper = "flex size-11 items-center justify-center rounded-full bg-raised hover:bg-line active:bg-tear disabled:bg-transparent disabled:text-muted";

/** A name left in the box counts too, so it's added as soon as they go on to something else. */
export function AddName({ label, value, onChange, onAdd }: { label: string; value: string; onChange: (value: string) => void; onAdd: () => void }) {
  return (
    <div className="mt-3 flex items-end gap-2">
      <Field className="flex-1" label={label} value={value} onChange={onChange} onEnter={onAdd} onBlur={onAdd} maxLength={30} autoCapitalize="words" />
      <QuietButton onClick={onAdd} disabled={!value.trim()} className="mb-0.5">
        Add
      </QuietButton>
    </div>
  );
}

/** Takes something away, and closes the sheet once that's saved. */
export function Remove({ children, onRemove }: { children: ReactNode; onRemove: () => Saving }) {
  const finish = useFinish();
  return <DeleteButton onClick={() => finish(onRemove())}>{children}</DeleteButton>;
}

export function DeleteButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 items-center gap-2 text-left font-medium text-money-owed hover:underline active:opacity-60">
      <Trash2 className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {children}
    </button>
  );
}
