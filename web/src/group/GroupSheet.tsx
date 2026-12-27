import { Share2 } from "lucide-react";
import { useState } from "react";
import { ledgerChanged } from "@shared/ledger";
import { attempt, changeGroup, type Cover, type GroupPage, makeGroup, removeGroup } from "@shared/server";

import { useInvite } from "../home/useInvite";
import { useHome } from "../ledger";
import { QuietButton } from "../ui/buttons";
import { AddName, Choice, Field, Pick, Remove } from "../ui/forms";
import { Sheet } from "../ui/Sheet";

type Props = {
  /** Left out for a new one. */
  group?: GroupPage;
  onSaved?: (id: string) => void;
  onRemoved?: () => void;
  onClose: () => void;
};

/** A group's name, cover and who's in it. */
export function GroupSheet({ group, onSaved, onRemoved, onClose }: Props) {
  const invite = useInvite();
  const members = group?.members ?? [];
  const mine = useHome().friends.filter((one) => one.mine);
  const friends = [...mine, ...members.filter((one) => !mine.some(({ id }) => id === one.id))];
  const [name, setName] = useState(group?.name ?? "");
  const [cover, setCover] = useState<Cover | "">(group?.cover ?? "");
  const [inside, setInside] = useState(members.map((one) => one.id));
  const [added, setAdded] = useState<string[]>([]);
  const [newcomer, setNewcomer] = useState("");
  const [checked, setChecked] = useState(false);
  const isAlone = !inside.length && !added.length;

  function add() {
    const typed = newcomer.trim();
    if (!typed) return;
    const same = (one: string) => one.toLowerCase() === typed.toLowerCase();
    const known = friends.find((one) => same(one.name));
    if (known) setInside([...new Set([...inside, known.id])]);
    else if (!added.some(same)) setAdded([...added, typed]);
    setNewcomer("");
  }
  function save() {
    setChecked(true);
    if (!name.trim() || isAlone) return;
    const edit = { name: name.trim(), cover: cover || null, friends: inside, new: added };
    return attempt(async () => {
      const saved = await (group ? changeGroup(group.id, edit) : makeGroup(edit));
      ledgerChanged();
      onSaved?.(saved.id);
    });
  }

  return (
    <Sheet title={group ? "Change the group" : "New group"} save={group ? "Save" : "Make the group"} onSave={save} onClose={onClose}>
      <div className="space-y-5">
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
        <div>
          <fieldset>
            <legend className="mb-1.5 text-muted">Who’s in it, besides you?</legend>
            <div className="flex flex-wrap gap-2">
              {friends.map(({ id, name }) => (
                <Pick key={id} chosen={inside.includes(id)} onChange={(chosen) => setInside(chosen ? [...inside, id] : inside.filter((one) => one !== id))}>
                  {name}
                </Pick>
              ))}
              {added.map((one) => (
                <Pick key={one} chosen onChange={() => setAdded(added.filter((other) => other !== one))}>
                  {one}
                </Pick>
              ))}
            </div>
          </fieldset>
          <AddName label="Someone new" value={newcomer} onChange={setNewcomer} onAdd={add} />
          {checked && isAlone && (
            <p role="alert" className="mt-1.5 text-money-owed">
              Add at least one person
            </p>
          )}
        </div>
        <Choice<Cover | ""> label="Cover" options={{ ...(group ? {} : { "": "Any" }), red: "Red", blue: "Blue", green: "Green" }} value={cover} onChange={setCover} />
        {group?.members.some((one) => !one.on_paisay) && (
          <div>
            <QuietButton icon={Share2} onClick={() => invite({ group: group.id })}>
              Invite the group
            </QuietButton>
            <p className="mt-2 text-[0.9375rem]/5.5 text-muted">One link for everyone. Each person picks their own name.</p>
          </div>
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
      </div>
    </Sheet>
  );
}
