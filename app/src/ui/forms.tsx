import { type ReactNode, useState } from "react";
import { TextInput, type TextInputProps, View, type ViewStyle } from "react-native";

import { newId } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { type Had, left, shareEqually, show, step } from "../units";
import { Press, QuietButton } from "./buttons";
import { Face, type FaceName, faceNames, type Someone } from "./Face";
import { Icon } from "./Icon";
import type { IconName } from "./icons";
import { type Saving, useFinish } from "./Sheet";
import { Words } from "./Words";

export const NEEDS_AMOUNT = "Enter an amount, like 240 or 99.50";

type FieldProps = Pick<TextInputProps, "maxLength" | "placeholder" | "autoCapitalize" | "autoCorrect"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What's wrong with it. */
  problem?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  keyboard?: "decimal-pad" | "number-pad" | "email-address";
  style?: ViewStyle;
};

export function Field({ label, value, onChange, problem, onEnter, keyboard, style, ...input }: FieldProps) {
  return (
    <View style={style}>
      <Words tone={color.muted} style={styles.label}>
        {label}
      </Words>
      <TextInput
        {...input}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onEnter}
        submitBehavior={onEnter ? "submit" : "blurAndSubmit"}
        keyboardType={keyboard}
        autoComplete="off"
        accessibilityLabel={label}
        placeholderTextColor={color.muted}
        cursorColor={color.text}
        selectionColor={color.brand}
        style={[styles.input, problem ? styles.wrong : null]}
      />
      {problem && (
        <Words tone={color.moneyOwed} accessibilityRole="alert" style={{ marginTop: 6 }}>
          {problem}
        </Words>
      )}
    </View>
  );
}

export function Pill({ children, chosen, onPress, many }: { children: string; chosen: boolean; onPress: () => void; many?: boolean }) {
  return (
    <Press
      onPress={onPress}
      selected={chosen}
      label={children}
      role={many ? "checkbox" : "button"}
      style={[styles.pill, { backgroundColor: chosen ? color.text : color.raised }]}
    >
      <Words weight={600} tone={chosen ? color.background : color.text} numberOfLines={1}>
        {children}
      </Words>
    </Press>
  );
}

/** Pick one of a few. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  style,
}: {
  label: string;
  options: Partial<Record<T, string>>;
  value: T;
  onChange: (value: T) => void;
  style?: ViewStyle;
}) {
  return (
    <View style={style}>
      <Words tone={color.muted} style={styles.label}>
        {label}
      </Words>
      <View style={styles.wrap}>
        {(Object.entries(options) as [T, string][]).map(([option, shown]) => (
          <Pill key={option} chosen={option === value} onPress={() => onChange(option)}>
            {shown}
          </Pill>
        ))}
      </View>
    </View>
  );
}

/** Their initial, or one of our portraits. It's always picked, never guessed from the name. */
export function PickFace({ person, face, onPick }: { person: Someone; face: FaceName | null; onPick: (face: FaceName | null) => void }) {
  const options = [null, ...(Object.keys(faceNames) as FaceName[])];
  return (
    <View style={{ marginTop: 20 }}>
      <Words tone={color.muted} style={styles.label}>
        Picture
      </Words>
      <View style={[styles.wrap, { justifyContent: "space-between", gap: 4 }]}>
        {options.map((option) => (
          <Press
            key={option}
            label={option ? faceNames[option] : "Initial"}
            selected={face === option}
            onPress={() => onPick(option)}
            style={{ padding: 2, borderRadius: 30, borderWidth: 3, borderColor: face === option ? color.text : "transparent" }}
          >
            <Face person={{ ...person, face: option }} size={38} />
          </Press>
        ))}
      </View>
    </View>
  );
}

type Table = { id: string; name: string; face: FaceName | null; colour: number | null; friend: string | null };

/** Who had it, and how much of it. */
export function WhoHadIt({
  quantity,
  people,
  had,
  onChange,
}: {
  quantity: number;
  people: Table[];
  had: Had;
  onChange: (people: Table[], had: Had) => void;
}) {
  const [newcomer, setNewcomer] = useState("");
  const having = people.filter((person) => had[person.id]).map((person) => person.id);
  const remaining = left(had, quantity);
  const isOver = remaining.startsWith("-");
  const set = (now: Had) => onChange(people, now);

  function add() {
    const typed = newcomer.trim();
    if (!typed) return;
    const known = people.find((person) => person.name.toLowerCase() === typed.toLowerCase());
    const person = known ?? { id: newId("p", people), name: typed, face: null, colour: null, friend: null };
    onChange(known ? people : [...people, person], step(had, person.id, 1, quantity));
    setNewcomer("");
  }

  return (
    <View>
      <View style={[styles.wrap, { marginBottom: 8 }]}>
        <QuietButton onPress={() => set(shareEqually(people.map((one) => one.id), quantity))}>Everyone equally</QuietButton>
        {quantity > 1 && having.length > 1 && having.length < people.length && (
          <QuietButton onPress={() => set(shareEqually(having, quantity))}>{`These ${having.length} equally`}</QuietButton>
        )}
        {having.length > 0 && <QuietButton onPress={() => set({})}>Nobody</QuietButton>}
      </View>
      {people.map((person) => {
        const units = had[person.id];
        const name = person.id === "me" && person.name === "Me" ? "You" : person.name;
        return (
          <View key={person.id} style={styles.person}>
            <Face person={person} size={32} />
            <Words size={18} weight={units ? 600 : 400} tone={units ? color.text : color.muted} numberOfLines={1} style={styles.grow}>
              {name}
            </Words>
            <Stepper label={`Less for ${name}`} icon="minus" disabled={!units} onPress={() => set(step(had, person.id, -1, quantity))} />
            <Words size={18} weight={600} style={styles.units} accessibilityLabel={`${name} had ${units ? show(units) : "none"}`}>
              {units ? show(units) : "0"}
            </Words>
            <Stepper label={`More for ${name}`} icon="plus" onPress={() => set(step(had, person.id, 1, quantity))} />
          </View>
        );
      })}
      <Words tone={isOver ? color.moneyOwed : color.muted} style={{ marginTop: 8 }} accessibilityLiveRegion="polite">
        {isOver
          ? `That’s ${show(remaining.slice(1))} more than there is.`
          : remaining === "0"
            ? "None left."
            : quantity === 1 && !having.length
              ? "Nobody has it."
              : `${show(remaining)} of ${quantity} left.`}
      </Words>
      <AddName label="Someone else’s name" value={newcomer} onChange={setNewcomer} onAdd={add} />
    </View>
  );
}

export function AddName({ label, value, onChange, onAdd }: { label: string; value: string; onChange: (value: string) => void; onAdd: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 12 }}>
      <Field style={styles.grow} label={label} value={value} onChange={onChange} onEnter={onAdd} maxLength={30} autoCapitalize="words" />
      <View style={{ paddingBottom: 2 }}>
        <QuietButton onPress={onAdd} disabled={!value.trim()}>
          Add
        </QuietButton>
      </View>
    </View>
  );
}

function Stepper({ label, icon, onPress, disabled }: { label: string; icon: IconName; onPress: () => void; disabled?: boolean }) {
  return (
    <Press label={label} onPress={onPress} disabled={disabled} style={[styles.stepper, disabled && { backgroundColor: "transparent" }]}>
      <Icon name={icon} size={20} />
    </Press>
  );
}

/** Takes something away, and closes the sheet once that's saved. */
export function Remove({ children, onRemove }: { children: string; onRemove: () => Saving }) {
  const finish = useFinish();
  return <DeleteButton onPress={() => finish(onRemove())}>{children}</DeleteButton>;
}

export function DeleteButton({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={styles.remove}>
      <Icon name="trash-2" size={20} tone={color.moneyOwed} />
      <Words weight={600} tone={color.moneyOwed} style={{ flexShrink: 1 }}>
        {children}
      </Words>
    </Press>
  );
}

const styles = themed(() => ({
  label: { marginBottom: 6 },
  input: {
    height: 48,
    paddingHorizontal: 16,
    paddingVertical: 0,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: color.raised,
    color: color.text,
    fontFamily: "Anek Latin",
    fontSize: 18,
  },
  wrong: { borderColor: color.moneyOwed },
  pill: { height: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grow: { flex: 1 },
  person: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 56, borderBottomWidth: 1, borderColor: color.line },
  units: { width: 46, textAlign: "center" },
  stepper: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.raised, alignItems: "center", justifyContent: "center" },
  remove: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 8, minHeight: 44 },
}));
