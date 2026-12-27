import { Share2, Trash2, Undo2, X } from "lucide-react";
import { useLocation } from "wouter";
import { aboutSplit, removing, useTalkedOver } from "@shared/conversation";
import { ledgerChanged } from "@shared/ledger";
import { rupees } from "@shared/money";
import { asText } from "@shared/names";
import { attempt, type Friend, removeSplit, unkeepSplit } from "@shared/server";

import { QuietButton, RoundButton } from "../ui/buttons";
import { useNotices } from "../ui/notices";
import { Header, useThen, useTitle } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { speak as sayAnywhere } from "../voice/sound";
import { useTalk } from "../voice/useTalk";
import { VoicePanel } from "../voice/VoicePanel";
import { Bill, People } from "./Bill";
import { SeePhoto } from "./SeePhoto";
import { Shares } from "./Shares";
import type { StageProps } from "./SplitPage";
import { Told } from "./Told";

/** Saying who had what, until it's saved. */
export function Conversation({ view, split, onOpen, back }: StageProps) {
  const [, navigate] = useLocation();
  const { toast, ask, share } = useNotices();
  const isWide = useIsWide();
  const { speak } = useThen();
  const { id } = view;
  const path = `/splits/${id}`;

  /** Back to where they came from, where the numbers have changed. */
  function leave() {
    toast({
      text: "Saved",
      async undo() {
        const problem = await attempt(() => unkeepSplit(id));
        ledgerChanged();
        toast({ text: problem || "It isn’t saved any more" });
      },
    });
    navigate(back);
    ledgerChanged();
  }

  const talk = useTalk(
    path,
    aboutSplit(split, (spoken) => {
      // This page is going, so the reply is said without it
      if (spoken && !talk.muted) sayAnywhere(path, { level: () => undefined, end: () => undefined });
      leave();
    }),
  );
  const over = useTalkedOver(view, split, talk, speak);
  const { said, draft, sums, isTold, title } = over;
  useTitle(title);

  async function save() {
    if (await split.keep()) leave();
  }
  async function throwAway() {
    const problem = await attempt(() => removeSplit(id));
    if (problem) return toast({ text: problem });
    navigate(back);
    ledgerChanged();
  }
  function askToRemove() {
    ask({
      ...removing(view),
      no: "Keep it",
      yes: "Remove",
      onYes: throwAway,
    });
  }

  const showsShares = over.showsShares && !isWide;
  const undo = view.can_undo && over.isIdle && <RoundButton label="Undo" icon={Undo2} onClick={split.undo} disabled={split.busy} />;
  const everyone = {
    draft,
    sums,
    knows: view.knows,
    alike: over.alike,
    async onPick(person: string, friend: Friend) {
      const problem = await over.pick(person, friend);
      if (problem) toast({ text: problem });
    },
    onOpen,
  };
  const after = (
    <>
      {over.canSend && (
        <QuietButton icon={Share2} onClick={() => share(() => asText(view))}>
          Send to friends
        </QuietButton>
      )}
      {over.canRemove && (
        <QuietButton icon={Trash2} onClick={askToRemove}>
          Remove
        </QuietButton>
      )}
    </>
  );
  const bill = (children: React.ReactNode) => (
    <Bill draft={draft} sums={sums} marked={over.marked} asking={over.isAsking} onOpen={onOpen}>
      <SeePhoto id={id} />
      {children}
    </Bill>
  );

  return (
    <>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {isTold ? (
          <>
            {view.saved === "no" ? (
              <Header title="Check this" back={{ onBack: throwAway }} label="Throw this away" icon={X} className="max-w-xl">
                {undo}
              </Header>
            ) : (
              <Header title={title} back={{ to: back }} className="max-w-xl">
                {undo}
              </Header>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto wide:pt-4">
              <Told
                {...everyone}
                day={draft.day ?? view.day}
                group={view.group?.name ?? ""}
                {...over.changes}
              >
                {after}
              </Told>
            </div>
          </>
        ) : isWide ? (
          <>
            <Header title={title} back={{ to: back }} className="max-w-6xl pr-13 xl:px-9">
              {undo}
            </Header>
            <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 gap-3 pl-1 xl:gap-8 xl:pl-6">
              <div className="min-w-0 flex-1 overflow-y-auto px-3 pt-1">{bill(null)}</div>
              <div className="w-73 flex-none overflow-y-auto pt-2 pr-13 pb-16 pl-2 xl:w-96">
                <Shares {...everyone} marked={over.isTalking ? over.marked : []}>
                  {after}
                </Shares>
              </div>
            </div>
          </>
        ) : showsShares ? (
          <>
            <Header title={title} back={{ onBack: () => over.choose("bill") }} label="Back to the bill">
              {undo}
            </Header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-16">
              <Shares {...everyone} marked={[]} onBack={() => over.choose("bill")}>
                {after}
              </Shares>
            </div>
          </>
        ) : (
          <>
            <Header title={title} back={{ to: back }}>
              {undo}
              <span className="amount pt-0.5 pr-1 text-[1.3125rem]/7">{rupees(sums.total)}</span>
            </Header>
            <People draft={draft} sums={sums} marked={over.isTalking ? [] : over.marked} onOpen={onOpen} />
            <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-1">{bill(after)}</div>
          </>
        )}
      </main>
      <VoicePanel
        talk={over.talk}
        text={said.text}
        language={view.talk.reply && view.saved !== "yes" ? view.talk.language : undefined}
        examples={[]}
        example={over.example}
        known={draft.people}
        action={said.canSave && (isTold || isWide || showsShares) ? { label: over.saveLabel, onClick: save, busy: split.busy } : undefined}
        aside={
          <>
            {view.talk.reply && view.talk.heard ? (
              <p className="mt-1 truncate text-muted wide:line-clamp-4 wide:whitespace-normal">You said “{view.talk.heard}”</p>
            ) : (
              over.starter && <p className="mt-1 text-pretty text-muted">{over.starter}</p>
            )}
            {over.hasShares && !isWide && !showsShares && (
              <p className="mt-3">
                <QuietButton onClick={() => over.choose("shares")}>See everyone’s share</QuietButton>
              </p>
            )}
          </>
        }
      />
    </>
  );
}
