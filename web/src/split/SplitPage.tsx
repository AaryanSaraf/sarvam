import { useState } from "react";
import type { View } from "@shared/server";
import { type Split, useSplit } from "@shared/useSplit";

import { Header, Opening, useBack } from "../ui/Page";
import { useNotices } from "../ui/notices";
import type { Opened } from "./Bill";
import { Check } from "./Check";
import { Conversation } from "./Conversation";
import { Reading } from "./Reading";
import { Shares } from "./Shares";
import { Edit } from "./sheets";
import { Told } from "./Told";

export type StageProps = {
  view: View;
  split: Split;
  onOpen: (opened: Opened) => void;
  /** Where they came from. */
  back: string;
};

/** One bill or expense, from reading the photo to everyone's share. */
export function SplitPage({ id }: { id: string }) {
  const split = useSplit(id);
  const [opened, setOpened] = useState<Opened>();
  // The bill as it was when the sheet opened. If talking changes it meanwhile, saving says so
  const [before, setBefore] = useState<View>();
  const { view } = split;
  const { to: back } = useBack(view?.group ? `/groups/${view.group.id}` : "/");

  if (!view || split.missing)
    return (
      <main className="flex h-full w-full flex-col">
        <Header back={{ to: back }} />
        <Opening problem={split.missing ? "This one isn’t here. It may have been made in another browser." : split.problem} />
      </main>
    );
  if (view.stage === "reading") return <Reading id={id} problem={split.problem} back={back} />;
  if (view.by) return <Theirs view={view} by={view.by} back={back} />;

  const props = {
    view,
    split,
    back,
    onOpen(what: Opened) {
      setBefore(view);
      setOpened(what);
    },
  };
  return (
    <>
      {view.stage === "check" ? <Check {...props} /> : <Conversation {...props} />}
      {opened && before && <Edit view={before} opened={opened} onSave={(draft) => split.edit(draft, before)} onClose={() => setOpened(undefined)} />}
    </>
  );
}

/** An expense a friend added. It can be looked at, and only they can change it. */
function Theirs({ view, by, back }: { view: View; by: string; back: string }) {
  const { toast } = useNotices();
  const { draft, sums } = view;
  const props = {
    draft,
    sums,
    marked: [],
    knows: {},
    alike: {},
    onPick: () => undefined,
    onOpen: () => toast({ text: `${by} added this, so only ${by} can change it` }),
  };
  const note = (
    <p className="text-[0.9375rem]/5.5 text-muted">
      Added by {by}. If something’s wrong, ask {by} to change it.
    </p>
  );
  return (
    <main className="mx-auto flex h-full w-full max-w-2xl flex-col">
      <Header title={(draft.no_bill ? draft.items[0]?.name : draft.place) || "Bill"} back={{ to: back }} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {draft.no_bill ? (
          <Told {...props} day={view.day} group={view.group?.name ?? ""} isTheirs>
            {note}
          </Told>
        ) : (
          <div className="px-5 pt-1 pb-16">
            <Shares {...props}>{note}</Shares>
          </div>
        )}
      </div>
    </main>
  );
}
