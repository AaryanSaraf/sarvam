import { useState } from "react";
import { Alert, Image, Pressable, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { aboutSplit, removing, useTalkedOver } from "@shared/conversation";
import { howItAddsUp } from "@shared/edits";
import { ledgerChanged } from "@shared/ledger";
import { rupees } from "@shared/money";
import { asText } from "@shared/names";
import { type Split, useSplit } from "@shared/useSplit";

import { useBack, useNav, useStatusBar } from "../nav";
import { photos } from "../scan/photo";
import { attempt, type Friend, removeSplit, unkeepSplit, type View as Shown } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { MainButton, QuietButton, RoundButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Header } from "../ui/Header";
import { useToast } from "../ui/Toast";
import { Amount, Words } from "../ui/Words";
import { speak as sayAnywhere } from "../voice/speak";
import { useTalk } from "../voice/useTalk";
import { VoicePanel } from "../voice/VoicePanel";
import { Bill, type Opened, People } from "./Bill";
import { Reading } from "./Reading";
import { Shares } from "./Shares";
import { Edit } from "./sheets";
import { Told } from "./Told";

type Props = { view: Shown; split: Split; onOpen: (opened: Opened) => void };

/** One bill or expense, from reading the photo to everyone's share. */
export function SplitScreen({ id, first, speak }: { id: string; first?: Shown; speak?: boolean }) {
  const nav = useNav();
  const split = useSplit(id, first);
  const [opened, setOpened] = useState<Opened>();
  // The bill as it was when the sheet opened. If talking changes it meanwhile, saving says so
  const [before, setBefore] = useState<Shown>();
  const { view } = split;

  if (!view || split.missing)
    return (
      <View style={{ flex: 1 }}>
        <Header onBack={nav.back} />
        <Words size={18} tone={color.muted} accessibilityLiveRegion="polite" style={styles.middle}>
          {split.missing ? "This one isn’t here any more." : split.problem || "Opening…"}
        </Words>
      </View>
    );
  if (view.stage === "reading") return <Reading id={id} problem={split.problem} />;
  if (view.by) return <Theirs view={view} by={view.by} />;

  const props = {
    view,
    split,
    onOpen(what: Opened) {
      setBefore(view);
      setOpened(what);
    },
  };
  return (
    <View style={{ flex: 1 }}>
      {view.stage === "check" ? <Check {...props} /> : <Conversation {...props} speak={speak} />}
      {opened && before && <Edit view={before} opened={opened} onSave={(draft) => split.edit(draft, before)} onClose={() => setOpened(undefined)} />}
    </View>
  );
}

/** An expense a friend added. It can be looked at, and only they can change it. */
function Theirs({ view, by }: { view: Shown; by: string }) {
  const nav = useNav();
  const toast = useToast();
  const { draft, sums } = view;
  useStatusBar("dark");
  const props = {
    draft,
    sums,
    knows: {},
    alike: {},
    onPick: () => undefined,
    onOpen: () => toast({ text: `${by} added this, so only ${by} can change it` }),
    children: (
      <Words size={15} line={21} tone={color.muted} style={{ flexShrink: 1 }}>
        {`Added by ${by}. If something’s wrong, ask ${by} to change it.`}
      </Words>
    ),
  };
  return (
    <View style={{ flex: 1 }}>
      <Header title={(draft.no_bill ? draft.items[0]?.name : draft.place) || "Bill"} onBack={nav.back} />
      {draft.no_bill ? <Told {...props} day={view.day} group={view.group?.name ?? ""} marked={[]} isTheirs /> : <Shares {...props} onBack={nav.back} />}
    </View>
  );
}

/** Only for a bill whose lines don't add up to its total, or that's being typed in. */
function Check({ view, split, onOpen }: Props) {
  const nav = useNav();
  const { bottom } = useSafeAreaInsets();
  const { draft, sums } = view;
  const problem = split.problem || view.problem;
  const { isEmpty, isOff, text, detail } = howItAddsUp(view);
  useStatusBar("dark");

  return (
    <>
      <Header title="Check the bill" onBack={nav.back}>
        <SeePhoto id={view.id} />
      </Header>
      <Bill draft={draft} sums={sums} marked={[]} checking onOpen={onOpen} />
      <View style={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: Math.max(bottom, 12) + 14, backgroundColor: color.background }}>
        <View style={{ flexDirection: "row", gap: 14, marginBottom: 16 }}>
          <Coin mood="quiet" />
          <View style={{ flex: 1 }}>
            <Words size={20} line={28} weight={600} accessibilityRole={problem ? "alert" : undefined} style={{ paddingTop: 5 }}>
              {problem || text}
            </Words>
            {detail !== "" && !problem && <Words tone={color.muted}>{detail}</Words>}
          </View>
        </View>
        {isEmpty ? (
          <MainButton onPress={() => onOpen({ what: "item" })}>Add a dish</MainButton>
        ) : (
          <MainButton onPress={split.confirm} disabled={split.busy}>
            {isOff ? "Go on anyway" : "Looks right"}
          </MainButton>
        )}
      </View>
    </>
  );
}

function Conversation({ view, split, onOpen, speak }: Props & { speak?: boolean }) {
  const nav = useNav();
  const toast = useToast();
  const { id } = view;
  const path = `/splits/${id}`;
  useStatusBar("dark");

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
    nav.back();
    ledgerChanged();
  }

  const talk = useTalk(
    path,
    aboutSplit(split, (spoken) => {
      // This screen is going, so the reply is said without it
      if (spoken && !talk.muted) sayAnywhere(path);
      leave();
    }),
  );
  const over = useTalkedOver(view, split, talk, speak);
  const { said, draft, sums, isTold, title, showsShares } = over;
  const newcomers = {
    knows: view.knows,
    alike: over.alike,
    async onPick(person: string, friend: Friend) {
      const problem = await over.pick(person, friend);
      if (problem) toast({ text: problem });
    },
  };

  async function save() {
    if (await split.keep()) leave();
  }
  async function throwAway() {
    const problem = await attempt(() => removeSplit(id));
    if (problem) return toast({ text: problem });
    nav.back();
    ledgerChanged();
  }
  function askToRemove() {
    const { title, text } = removing(view);
    Alert.alert(title, text, [
      { text: "Keep it", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: throwAway },
    ]);
  }

  const undo = view.can_undo && over.isIdle && <RoundButton label="Undo" icon="undo-2" onPress={split.undo} disabled={split.busy} />;
  const after = (
    <>
      {over.canSend && (
        <QuietButton icon="share-2" onPress={() => Share.share({ message: asText(view) })}>
          Send to friends
        </QuietButton>
      )}
      {over.canRemove && (
        <QuietButton icon="trash-2" onPress={askToRemove}>
          Remove
        </QuietButton>
      )}
    </>
  );

  return (
    <>
      {isTold ? (
        <>
          {view.saved === "no" ? (
            <Header icon="x" label="Throw this away" title="Check this" onBack={throwAway}>
              {undo}
            </Header>
          ) : (
            <Header title={title} onBack={nav.back}>
              {undo}
            </Header>
          )}
          <Told
            {...newcomers}
            draft={draft}
            sums={sums}
            day={draft.day ?? view.day}
            group={view.group?.name ?? ""}
            {...over.changes}
            onOpen={onOpen}
          >
            {after}
          </Told>
        </>
      ) : showsShares ? (
        <>
          <Header label="Back to the bill" title={title} onBack={() => over.choose("bill")}>
            {undo}
          </Header>
          <Shares {...newcomers} draft={draft} sums={sums} onOpen={onOpen} onBack={() => over.choose("bill")}>
            {after}
          </Shares>
        </>
      ) : (
        <>
          <Header title={title} onBack={nav.back}>
            {undo}
            <Amount size={21} line={28} style={{ paddingTop: 2, paddingRight: 4 }}>
              {rupees(sums.total)}
            </Amount>
          </Header>
          <People draft={draft} sums={sums} marked={over.isTalking ? [] : over.marked} onOpen={onOpen} />
          <Bill draft={draft} sums={sums} marked={over.marked} asking={over.isAsking} onOpen={onOpen}>
            <SeePhoto id={id} />
            {after}
          </Bill>
        </>
      )}
      <VoicePanel
        talk={over.talk}
        text={said.text}
        example={over.example}
        known={draft.people}
        action={said.canSave && (isTold || showsShares) ? { label: over.saveLabel, onPress: save, busy: split.busy } : undefined}
        aside={
          <>
            {view.talk.reply && view.talk.heard ? (
              <Words tone={color.muted} numberOfLines={1}>{`You said “${view.talk.heard}”`}</Words>
            ) : (
              over.starter !== "" && <Words tone={color.muted}>{over.starter}</Words>
            )}
            {over.hasShares && !showsShares && (
              <View style={{ flexDirection: "row", marginTop: 12 }}>
                <QuietButton onPress={() => over.choose("shares")}>See everyone’s share</QuietButton>
              </View>
            )}
          </>
        }
      />
    </>
  );
}

/** The photo they took, kept only while the app is open. */
function SeePhoto({ id }: { id: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const photo = photos.get(id);
  if (!photo) return null;
  return (
    <>
      <QuietButton onPress={() => setIsOpen(true)}>See the photo</QuietButton>
      {isOpen && <Photo uri={photo} onClose={() => setIsOpen(false)} />}
    </>
  );
}

function Photo({ uri, onClose }: { uri: string; onClose: () => void }) {
  useBack(onClose);
  useStatusBar("light");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="The bill you scanned. Close it" onPress={onClose} style={styles.photo}>
      <Image source={{ uri }} resizeMode="contain" style={{ flex: 1 }} />
    </Pressable>
  );
}

const styles = themed(() => ({
  middle: { textAlign: "center", marginTop: 120, paddingHorizontal: 32 },
  photo: { ...StyleSheet.absoluteFill, zIndex: 20, backgroundColor: color.voice },
}));
