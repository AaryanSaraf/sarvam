import { useEffect, useRef, useState } from "react";
import { Alert, Image, Pressable, Share, StyleSheet, View } from "react-native";

import { attempt, ledgerChanged } from "../ledger";
import { mentioned } from "../mentions";
import { rupees } from "../money";
import { asText } from "../names";
import { useBack, useNav, useStatusBar } from "../nav";
import { photos } from "../scan/photo";
import { type Friend, getAlike, removeSplit, type View as Shown, unkeepSplit } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { MainButton, QuietButton, RoundButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Header } from "../ui/Header";
import { useToast } from "../ui/Toast";
import { Amount, Words } from "../ui/Words";
import { speak as sayAnywhere } from "../voice/speak";
import { type Reply, useTalk } from "../voice/useTalk";
import { VoicePanel } from "../voice/VoicePanel";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bill, type Opened, People } from "./Bill";
import { Reading } from "./Reading";
import { Shares } from "./Shares";
import { Edit } from "./sheets";
import { Told } from "./Told";
import { type Split, useSplit } from "./useSplit";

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

/** Friends that the new people on it could be. Asked for again when somebody new turns up. */
function useAlike({ id, draft, knows }: Shown) {
  const [alike, setAlike] = useState<Record<string, Friend[]>>({});
  const newcomers = draft.people.filter((person) => knows[person.id] === "new").map((person) => `${person.id} ${person.name}`);
  const who = newcomers.join();
  useEffect(() => {
    setAlike({});
    if (!who) return;
    let isGone = false;
    // It's only a hint, so without an answer there just isn't one
    getAlike(id).then((found) => !isGone && setAlike(found), () => undefined);
    return () => {
      isGone = true;
    };
  }, [id, who]);
  return alike;
}

/** Only for a bill whose lines don't add up to its total, or that's being typed in. */
function Check({ view, split, onOpen }: Props) {
  const nav = useNav();
  const { bottom } = useSafeAreaInsets();
  const { draft, sums } = view;
  const problem = split.problem || view.problem;
  const isEmpty = !draft.items.length;
  const gap = draft.total !== null && draft.total !== sums.lines_total;
  const text = isEmpty
    ? "Add what’s on the bill"
    : gap
      ? `These add up to ${rupees(sums.lines_total)}, but the bill says ${rupees(draft.total ?? 0)}`
      : draft.total === null
        ? `These add up to ${rupees(sums.lines_total)}`
        : "It adds up";
  const detail = isEmpty ? "" : gap ? "Look for a line that’s missing or misread, and tap it." : "Tap anything that’s wrong to fix it.";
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
            {gap ? "Go on anyway" : "Looks right"}
          </MainButton>
        )}
      </View>
    </>
  );
}

/** What we said last, or would ask now. */
function lastReply(view: Shown): Reply & { canSave: boolean } {
  const { draft, sums, talk, next, saved } = view;
  const topic = talk.reply ? talk.topic : next.topic;
  const owed = !!draft.paid_by && sums.people.some((person) => person.amount && person.id !== draft.paid_by);
  const canSave = topic === "done" && owed && saved !== "yes";
  const text = saved === "yes" ? "This one’s saved. Say it if something should change." : talk.reply || next.text;
  return { text, asks: topic !== "saved" && (topic !== "done" || canSave), offers: canSave, canSave };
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

  const talk = useTalk<Shown>(path, {
    say: split.say,
    paused: split.show,
    reply(answer, spoken) {
      if (answer.talk.topic !== "saved") return lastReply(answer);
      // This screen is going, so the reply is said without it
      if (spoken && !talk.muted) sayAnywhere(path);
      leave();
    },
  });

  // Said on Home, and answered here
  const started = useRef(false);
  useEffect(() => {
    if (!speak || started.current) return;
    started.current = true;
    talk.sayAloud(lastReply(view));
  });
  const isIdle = talk.phase === "idle";
  useEffect(() => {
    if (isIdle) split.forgetPreview();
  }, [isIdle]);

  const [chosen, setChosen] = useState<"bill" | "shares">();
  // Whatever they went back to look at, a new answer moves things on
  const answered = view.talk.reply ? view.version : 0;
  useEffect(() => {
    if (answered) setChosen(undefined);
  }, [answered]);

  const alike = useAlike(view);
  async function pick(person: string, friend: Friend) {
    const people = view.draft.people.map((one) => (one.id === person ? { ...one, name: friend.name } : one));
    const problem = await split.edit({ ...view.draft, people }, view);
    if (problem) toast({ text: problem });
  }
  const newcomers = { knows: view.knows, alike, onPick: pick };

  const said = lastReply(view);
  const { draft, sums } = split.preview ?? view;
  // An open microphone that nobody has answered yet leaves everything as it was
  const isTalking = (talk.phase === "listening" && talk.words.now !== "") || talk.phase === "finishing" || talk.phase === "thinking";
  const topic = view.talk.reply ? view.talk.topic : view.next.topic;
  // Before anyone has said anything, asking on every line is only noise
  const hasBegun = view.draft.items.some((item) => Object.keys(item.had).length);
  const asking = hasBegun && view.talk.topic !== "unclear" ? view.next.about : [];
  const named = isTalking ? mentioned(talk.words.now, draft.items) : [];
  // The clean words after a pause can be in another script, so the last dishes stay lit until the split is back
  const lastNamed = useRef<{ dishes: string[]; preview: typeof split.preview }>({ dishes: [], preview: undefined });
  if (!isTalking) lastNamed.current = { dishes: [], preview: undefined };
  else if (named.length) lastNamed.current = { dishes: named, preview: split.preview };
  const heard = lastNamed.current.preview === split.preview ? lastNamed.current.dishes : [];
  const marked = isTalking ? (heard.length ? heard : (split.preview?.changed ?? [])) : asking.length ? asking : view.talk.changed;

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
    const isKept = view.saved !== "no";
    Alert.alert(isKept ? "Remove this expense?" : "Remove this bill?", isKept ? "What everyone owes for it goes too. This can’t be undone." : "This can’t be undone.", [
      { text: "Keep it", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: throwAway },
    ]);
  }

  const isTold = draft.no_bill;
  const isFinished = topic === "done" || (topic === "saved" && !sums.unassigned);
  const showsShares = !isTold && (chosen ?? (isFinished ? "shares" : "bill")) === "shares";
  const everyDishIsSomeones = ["paid", "payer", "done"].includes(view.next.topic);
  const undo = view.can_undo && isIdle && <RoundButton label="Undo" icon="undo-2" onPress={split.undo} disabled={split.busy} />;
  const [first, second] = draft.items.map((item) => item.name);
  const example = isTold ? "“नहीं, Karan भी था”" : `“${first ?? "Paneer"} सबने share किया${second ? `, ${second} Rahul का था` : ""}”`;

  const after = (
    <>
      {isFinished && !sums.unassigned && (
        <QuietButton icon="share-2" onPress={() => Share.share({ message: asText(view) })}>
          Send to friends
        </QuietButton>
      )}
      {(view.saved !== "no" || !isTold) && (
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
            <Header title={draft.items[0]?.name} onBack={nav.back}>
              {undo}
            </Header>
          )}
          <Told
            {...newcomers}
            draft={draft}
            sums={sums}
            day={draft.day ?? view.day}
            group={view.group?.name ?? ""}
            // The first time, all of it is new
            marked={isTalking || split.was?.total ? marked : []}
            was={split.preview ? view.sums : split.was}
            onOpen={onOpen}
          >
            {after}
          </Told>
        </>
      ) : showsShares ? (
        <>
          <Header label="Back to the bill" title={draft.place || "Your bill"} onBack={() => setChosen("bill")}>
            {undo}
          </Header>
          <Shares {...newcomers} draft={draft} sums={sums} onOpen={onOpen} onBack={() => setChosen("bill")}>
            {after}
          </Shares>
        </>
      ) : (
        <>
          <Header title={draft.place || "Your bill"} onBack={nav.back}>
            {undo}
            <Amount size={21} line={28} style={{ paddingTop: 2, paddingRight: 4 }}>
              {rupees(sums.total)}
            </Amount>
          </Header>
          <People draft={draft} sums={sums} marked={isTalking ? [] : marked} onOpen={onOpen} />
          <Bill draft={draft} sums={sums} marked={marked} asking={!isTalking && asking.length > 0} onOpen={onOpen}>
            <SeePhoto id={id} />
            {after}
          </Bill>
        </>
      )}
      <VoicePanel
        talk={split.problem && !talk.problem ? { ...talk, problem: split.problem } : talk}
        text={said.text}
        example={isTold ? "Karan was there too" : "Rahul had 2 naan"}
        known={draft.people}
        action={said.canSave && (isTold || showsShares) ? { label: view.saved === "changed" ? "Save the change" : "Save", onPress: save, busy: split.busy } : undefined}
        aside={
          <>
            {view.talk.reply && view.talk.heard ? (
              <Words tone={color.muted} numberOfLines={1}>{`You said “${view.talk.heard}”`}</Words>
            ) : (
              topic === "start" && <Words tone={color.muted}>{example}</Words>
            )}
            {!isTold && !showsShares && everyDishIsSomeones && (
              <View style={{ flexDirection: "row", marginTop: 12 }}>
                <QuietButton onPress={() => setChosen("shares")}>See everyone’s share</QuietButton>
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
