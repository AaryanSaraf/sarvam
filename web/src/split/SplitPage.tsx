import { ChevronLeft, Undo2, X } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { mainButton, quietButton, RoundButton, RoundLink, row } from "../components/buttons";
import { Coin } from "../components/Coin";
import { Face } from "../components/Face";
import { rupees } from "../money";
import type { Draft, View } from "../split/api";
import { Bill, type Opened } from "../split/Bill";
import { asText, called, whatChanged, whatTheyHad } from "../split/names";
import { photos } from "../split/photo";
import { AmountSheet, ExtraSheet, ItemSheet, PayerSheet, PersonSheet, PlaceSheet } from "../split/sheets";
import { type Split, useSplit } from "../split/useSplit";
import { useTalk } from "../split/useTalk";
import { Corners, Viewfinder } from "../split/Viewfinder";
import { VoicePanel } from "../split/VoicePanel";
import { NotFound } from "./NotFound";

/** Everything above the voice panel, or next to it when the phone is on its side. */
const page = "flex min-h-0 min-w-0 flex-1 flex-col";

type Props = { view: View; split: Split; onOpen: (opened: Opened) => void };

/** One bill, from reading the photo to everyone's share. */
export function SplitBill({ id }: { id: string }) {
  const split = useSplit(id);
  const [opened, setOpened] = useState<Opened>();
  const { view } = split;

  if (split.missing) return <NotFound title="This bill isn’t here" message="It may have been made in another browser." />;
  if (!view)
    return (
      <p role="status" className="m-auto px-8 text-center text-lg text-balance text-muted">
        {split.problem || "Opening the bill…"}
      </p>
    );
  if (view.stage === "reading") return <Reading id={id} problem={split.problem} />;

  return (
    <>
      {view.stage === "check" ? (
        <Check view={view} split={split} onOpen={setOpened} />
      ) : (
        <Talk view={view} split={split} onOpen={setOpened} />
      )}
      {opened && <Edit view={view} opened={opened} split={split} onClose={() => setOpened(undefined)} />}
    </>
  );
}

function Edit({ view, opened, split, onClose }: { view: View; opened: Opened; split: Split; onClose: () => void }) {
  // The bill as it was when this opened. If talking changes it meanwhile, saving says so.
  const [before] = useState(view);
  const { draft } = before;
  const props = { view: before, onSave: (changed: Draft) => split.save(changed, before), onClose };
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
    default:
      return <AmountSheet {...props} which={opened.what} />;
  }
}

function Reading({ id, problem }: { id: string; problem: string }) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, []);
  const photo = photos.get(id);

  return (
    <Viewfinder
      header={<RoundLink to="/" label="Stop and go back" icon={X} look="voice" />}
      panel={
        <div className="flex min-h-24 items-start gap-3.5">
          <Coin mood="thinking" />
          <div>
            <h1 className="pt-1 text-[1.5625rem]/8.25 font-semibold tracking-tight">Reading the bill…</h1>
            <p role="status" className="mt-0.5 text-balance text-on-voice-muted">
              {problem || (isSlow ? "Still going. Long bills take a bit more time." : "This usually takes about 5 seconds.")}
            </p>
          </div>
        </div>
      }
    >
      {photo && !photo.isPdf && <img src={photo.url} alt="The bill you scanned" className="absolute inset-0 size-full object-cover" />}
      <Corners>
        <span className="absolute inset-x-2 top-0 h-0.75 animate-scan rounded-full bg-brand" />
      </Corners>
    </Viewfinder>
  );
}

function Header({ back, title, children }: { back: ReactNode; title: string; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    // The button that led here is gone, so the keyboard and screen readers go on from the top
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header className="flex flex-none items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
      {back}
      <h1 ref={heading} tabIndex={-1} className="min-w-0 flex-1 truncate pt-0.5 text-[1.3125rem]/7 font-bold tracking-tight outline-none">
        {title}
      </h1>
      {children}
    </header>
  );
}

/** Only for a bill whose lines don't add up to its total, or that's being typed in. */
function Check({ view, split, onOpen }: Props) {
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

  return (
    <>
      <main className={page}>
        <Header back={<RoundLink to="/" label="Back" icon={ChevronLeft} />} title="Check the bill">
          <SeePhoto id={view.id} />
        </Header>
        <div className="min-h-0 flex-1 overflow-y-auto pt-1">
          <Bill view={view} onOpen={onOpen} />
        </div>
      </main>
      <section
        aria-label="Does it add up?"
        className="relative z-10 max-h-[65dvh] flex-none overflow-y-auto bg-background px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sideways:max-h-full sideways:w-88 sideways:self-end"
      >
        <div className="mb-4 flex items-start gap-3.5">
          <Coin mood="quiet" />
          <div>
            <p role={problem ? "alert" : "status"} className="pt-1 text-[1.25rem]/7 font-semibold tracking-tight text-balance">
              {problem || text}
            </p>
            {detail && !problem && <p className="mt-0.5 text-balance text-muted">{detail}</p>}
          </div>
        </div>
        {isEmpty ? (
          <button type="button" onClick={() => onOpen({ what: "item" })} className={mainButton}>
            Add a dish
          </button>
        ) : (
          <button type="button" onClick={split.confirm} disabled={split.busy} className={mainButton}>
            {gap ? "Go on anyway" : "Looks right"}
          </button>
        )}
      </section>
    </>
  );
}

function Talk({ view, split, onOpen }: Props) {
  const talk = useTalk(view.id, split.say);
  const topic = view.talk.reply ? view.talk.topic : view.next.topic;
  const [chosen, setChosen] = useState<"bill" | "shares">();
  // Whatever they went back to look at, a new answer moves things on
  const answered = view.talk.reply ? view.version : 0;
  useEffect(() => {
    if (answered) setChosen(undefined);
  }, [answered]);

  const everyDishIsSomeones = ["paid", "payer", "done"].includes(view.next.topic);
  const panel = { view, split, talk };
  if ((chosen ?? (topic === "done" ? "shares" : "bill")) === "shares")
    return (
      <>
        <main className={page}>
          <Shares view={view} split={split} onOpen={onOpen} onBack={() => setChosen("bill")} />
        </main>
        <VoicePanel {...panel} action={<Share view={view} />} />
      </>
    );

  return (
    <>
      <main className={page}>
        <Header back={<RoundLink to="/" label="Scan another bill" icon={ChevronLeft} />} title={view.draft.place || "Your bill"}>
          {view.can_undo && <RoundButton label="Undo" icon={Undo2} onClick={split.undo} disabled={split.busy} />}
          <span className="pt-0.5 pr-1 text-[1.3125rem]/7 font-bold tabular-nums">{rupees(view.sums.total)}</span>
        </Header>
        <People view={view} onOpen={onOpen} />
        <div className="min-h-0 flex-1 overflow-y-auto pt-1">
          <Bill view={view} onOpen={onOpen} photo={<SeePhoto id={view.id} />} />
        </div>
      </main>
      <VoicePanel
        {...panel}
        aside={
          everyDishIsSomeones && (
            <button type="button" onClick={() => setChosen("shares")} className={`${quietButton} mt-3`}>
              See everyone’s share
            </button>
          )
        }
      />
    </>
  );
}

/** Everyone so far, with what they'd pay right now. */
function People({ view: { draft, sums }, onOpen }: { view: View; onOpen: (opened: Opened) => void }) {
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const [first, ...others] = draft.people;
  if (first && !others.length && !amounts[first.id])
    return (
      <div className="flex flex-none items-center gap-3.5 px-5 pb-4">
        <Face person={first} className="size-14" />
        <p className="text-balance text-muted">
          <strong className="font-semibold text-text">Just you so far.</strong> Friends show up here when you say their names.
        </p>
      </div>
    );
  return (
    <ul
      aria-label="Each person so far"
      className="grid flex-none snap-x auto-cols-[minmax(5.5rem,1fr)] grid-flow-col overflow-x-auto px-3 pb-2 [scrollbar-width:none]"
    >
      {draft.people.map((person) => (
        <li key={person.id} className="min-w-0 snap-start">
          <button
            type="button"
            onClick={() => onOpen({ what: "person", id: person.id })}
            className="flex w-full flex-col items-center rounded-xl px-0.5 py-1 -outline-offset-2 hover:bg-raised active:bg-line"
          >
            <Face person={person} className="size-10 animate-land" />
            <span className="mt-1 max-w-full truncate text-[0.9375rem]/5 text-muted">{called(person)}</span>
            <span className="font-bold leading-5 tabular-nums">{rupees(amounts[person.id] ?? 0)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Shares({ view, split, onOpen, onBack }: Props & { onBack: () => void }) {
  const { draft, sums } = view;
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const billed = draft.total ?? sums.lines_total;
  const total = rupees(sums.total);

  return (
    <>
      <Header back={<RoundButton label="Back to the bill" icon={ChevronLeft} onClick={onBack} />} title={draft.place || "Your bill"}>
        {view.can_undo && <RoundButton label="Undo" icon={Undo2} onClick={split.undo} disabled={split.busy} />}
      </Header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-16">
        <p className="text-lg/6 text-muted">
          {billed === sums.total ? (
            "The whole bill"
          ) : (
            <>
              <s>
                <span className="sr-only">instead of </span>
                {rupees(billed)}
              </s>{" "}
              {whatChanged(draft)}
            </>
          )}
        </p>
        <p className={`amount mt-1 mb-3.5 ${total.length > 8 ? "text-[min(3.25rem,14vw)]/[1.08]" : "text-[min(4.5rem,19vw)]/[1.03]"}`}>{total}</p>
        <ul className="border-t border-line">
          {draft.people.map((person) => (
            <li key={person.id} className="border-b border-line last:border-0">
              <button
                type="button"
                onClick={() => onOpen({ what: "person", id: person.id })}
                className={`${row} flex min-h-18.5 w-full items-center gap-3.5 py-3`}
              >
                <Face person={person} className="size-12" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[1.1875rem]/6 font-semibold break-words">
                    {called(person)}
                    {person.id === draft.paid_by && <span className="font-normal text-muted"> paid the bill</span>}
                  </span>
                  <span className="block text-[0.9375rem]/5 text-pretty text-muted">
                    {whatTheyHad(person.id, draft) || "Nothing on the bill"}
                  </span>
                </span>
                <span className="text-[1.4375rem]/7 font-bold tracking-tight tabular-nums">{rupees(amounts[person.id] ?? 0)}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {!draft.paid_by && draft.people.length > 1 && (
            <button type="button" onClick={() => onOpen({ what: "payer" })} className={quietButton}>
              Who paid?
            </button>
          )}
          {sums.unassigned > 0 && (
            <button type="button" onClick={onBack} className={quietButton}>
              {rupees(sums.unassigned)} left to split
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function Share({ view }: { view: View }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const text = asText(view);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // They closed the share menu
    }
  }
  return (
    <button type="button" onClick={share} className={`${mainButton} min-h-17`}>
      <span role="status">{copied ? "Copied" : "Send to friends"}</span>
    </button>
  );
}

/** The picture they picked, kept only in this tab. */
function SeePhoto({ id }: { id: string }) {
  const photo = photos.get(id);
  if (!photo) return null;
  return (
    <a href={photo.url} target="_blank" rel="noreferrer" className={quietButton}>
      {photo.isPdf ? "See the PDF" : "See the photo"}
    </a>
  );
}
