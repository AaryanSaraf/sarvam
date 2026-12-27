import { useState } from "react";
import { View } from "react-native";

import { useInvite } from "../invite";
import { attempt, ledgerChanged } from "../ledger";
import { changeGroup, type Friend, type GroupPage, makeGroup, removeGroup } from "../server";
import { color } from "../tokens";
import { QuietButton } from "../ui/buttons";
import { AddName, Choice, Field, Pill, Remove } from "../ui/forms";
import type { Cover } from "../ui/Khata";
import { Sheet } from "../ui/Sheet";
import { Words } from "../ui/Words";

type Props = {
  /** Left out for a new one. */
  group?: GroupPage;
  friends: Friend[];
  onSaved?: (id: string) => void;
  onRemoved?: () => void;
  onClose: () => void;
};

/** A group's name, cover and who's in it. */
export function GroupSheet({ group, friends, onSaved, onRemoved, onClose }: Props) {
  const invite = useInvite();
  const [name, setName] = useState(group?.name ?? "");
  const [cover, setCover] = useState<Cover | "">(group?.cover ?? "");
  const [inside, setInside] = useState(group?.members.map((one) => one.id) ?? []);
  const [added, setAdded] = useState<string[]>([]);
  const [newcomer, setNewcomer] = useState("");
  const [checked, setChecked] = useState(false);
  const typed = newcomer.trim();
  const same = (one: string) => one.toLowerCase() === typed.toLowerCase();
  const isAlone = !inside.length && !added.length && !typed;

  const flip = (id: string) => setInside(inside.includes(id) ? inside.filter((one) => one !== id) : [...inside, id]);
  function add() {
    if (!typed) return;
    const known = friends.find((one) => same(one.name));
    if (known) {
      if (!inside.includes(known.id)) flip(known.id);
    } else if (!added.some(same)) setAdded([...added, typed]);
    setNewcomer("");
  }

  function save() {
    setChecked(true);
    if (!name.trim() || isAlone) return;
    // A name left in the box counts too
    const edit = { name: name.trim(), cover: cover || null, friends: inside, new: typed && !added.some(same) ? [...added, typed] : added };
    return attempt(async () => {
      const saved = await (group ? changeGroup(group.id, edit) : makeGroup(edit));
      ledgerChanged();
      onSaved?.(saved.id);
    });
  }

  return (
    <Sheet title={group ? "Change the group" : "New group"} save={group ? "Save" : "Make the group"} onSave={save} onClose={onClose}>
      <View style={{ gap: 20 }}>
        <Field
          label="Name"
          value={name}
          onChange={setName}
          maxLength={40}
          autoCapitalize="sentences"
          placeholder="Goa trip"
          autoFocus={!group}
          problem={checked && !name.trim() ? "Give it a name" : undefined}
        />
        <View>
          <Words tone={color.muted} style={{ marginBottom: 6 }}>
            Who’s in it, besides you?
          </Words>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {friends.map((friend) => (
              <Pill key={friend.id} many chosen={inside.includes(friend.id)} onPress={() => flip(friend.id)}>
                {friend.name}
              </Pill>
            ))}
            {added.map((one) => (
              <Pill key={one} many chosen onPress={() => setAdded(added.filter((other) => other !== one))}>
                {one}
              </Pill>
            ))}
          </View>
          <AddName label="Someone new" value={newcomer} onChange={setNewcomer} onAdd={add} />
          {checked && isAlone && (
            <Words tone={color.moneyOwed} accessibilityRole="alert" style={{ marginTop: 6 }}>
              Add at least one person
            </Words>
          )}
        </View>
        <Choice<Cover | ""> label="Cover" options={{ ...(group ? {} : { "": "Any" }), red: "Red", blue: "Blue", green: "Green" }} value={cover} onChange={setCover} />
        {group?.members.some((one) => !one.on_paisay) && (
          <View style={{ alignItems: "flex-start", gap: 8 }}>
            <QuietButton icon="share-2" onPress={() => invite({ group: group.id })}>
              Invite the group
            </QuietButton>
            <Words size={15} line={21} tone={color.muted}>
              One link for everyone. Each person picks their own name.
            </Words>
          </View>
        )}
        {group && (
          <Remove
            onRemove={() =>
              attempt(async () => {
                await removeGroup(group.id);
                onRemoved?.();
                ledgerChanged();
              })
            }
          >
            Remove this group
          </Remove>
        )}
      </View>
    </Sheet>
  );
}
