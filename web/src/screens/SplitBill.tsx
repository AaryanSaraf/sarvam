import { ChevronLeft, Share2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link } from "wouter";
import { rupees } from "../money";
import type { Draft, View } from "../split/api";
import { Bill, type Opened } from "../split/Bill";
import { Dock } from "../split/Dock";
import { asText } from "../split/names";
import { photos } from "../split/photo";
import { AmountSheet, ExtraSheet, ItemSheet, PersonSheet, PlaceSheet } from "../split/sheets";
import { type Split, useSplit } from "../split/useSplit";
import { NotBuilt } from "./NotBuilt";

/** One bill, from reading the photo to everyone's share. */
export function SplitBill({ id }: { id: string }) {
  const split = useSplit(id);
  const [opened, setOpened] = useState<Opened>();
  const { view } = split;

  if (split.missing) return <NotBuilt name="Split not found" message="It may have been made in another browser." />;
  if (!view) return <p className="py-20 text-center text-lg text-muted">{split.problem || "Opening the bill…"}</p>;
  if (view.stage === "reading") return <Reading id={id} problem={split.problem} />;

  return (
    <>
      {view.stage === "check" ? (
        <Check view={view} split={split} onOpen={setOpened} />
      ) : (
        <Shares view={view} split={split} onOpen={setOpened} />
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
    default:
      return <AmountSheet {...props} which={opened.what} />;
  }
}

function Heading({ children, end }: { children: string; end?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-11 items-center gap-1 max-lg:pt-2">
      <Link
        href="/split"
        aria-label="All splits"
        className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-text"
      >
        <ChevronLeft className="size-6" aria-hidden="true" />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold tracking-tight">{children}</h1>
      {end}
    </div>
  );
}

function Reading({ id, problem }: { id: string; problem: string }) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <Heading>Reading the bill</Heading>
      <p role="status" className="mb-5 text-lg text-muted">
        {problem || (isSlow ? "Still going. Long bills take a bit more time." : "This usually takes about 5 seconds.")}
      </p>
      <Photo id={id} reading />
    </>
  );
}

/** The picture they picked, kept only in this tab. */
function Photo({ id, reading }: { id: string; reading?: boolean }) {
  const photo = photos.get(id);
  if (!photo) return null;
  if (photo.isPdf)
    return (
      <a href={photo.url} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center rounded-full bg-raised px-5 font-medium">
        Open the PDF
      </a>
    );
  return (
    <a
      href={photo.url}
      target="_blank"
      rel="noreferrer"
      aria-label="Open the photo of the bill"
      className={`relative block overflow-hidden rounded-sheet bg-raised ${reading ? "max-h-[60dvh] max-w-md" : "max-h-40 lg:max-h-none"}`}
    >
      <img src={photo.url} alt="The bill you scanned" className="w-full" />
      {reading && <span className="absolute inset-x-0 top-0 h-0.5 animate-scan bg-brand" />}
    </a>
  );
}

function Check({ view, split, onOpen }: { view: View; split: Split; onOpen: (opened: Opened) => void }) {
  const { draft, sums, id } = view;
  const gap = draft.total === null ? 0 : draft.total - sums.lines_total;
  const problem = split.problem || view.problem;

  return (
    <>
      <Heading>Check the bill</Heading>
      <div className="grid gap-x-14 gap-y-5 pb-28 lg:grid-cols-[1.45fr_1fr] lg:pb-0">
        <div className="space-y-3 lg:order-2">
          <Photo id={id} />
          {problem && (
            <p role="alert" className="text-lg text-money-owed">
              {problem}
            </p>
          )}
          {gap !== 0 && draft.items.length > 0 && (
            <p role="status" className="text-lg">
              These lines add up to {rupees(sums.lines_total)}, but the bill says {rupees(draft.total ?? 0)}. Look for one that’s
              missing or misread.
            </p>
          )}
          {gap === 0 && draft.items.length > 0 && (
            <p role="status" className="text-lg text-muted">
              {draft.total === null ? "No total was found on the bill, so I’ll go by the lines." : "The lines add up to the total."}{" "}
              Tap anything that’s wrong to fix it.
            </p>
          )}
        </div>
        <Bill view={view} onOpen={onOpen} />
      </div>
      <div
        data-dock
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mt-6 lg:border-0 lg:px-0"
      >
        <button
          type="button"
          onClick={split.confirm}
          disabled={!draft.items.length || split.busy}
          className="mx-auto block h-14 w-full max-w-lg rounded-full bg-text text-lg font-medium text-background hover:opacity-85 disabled:opacity-50 lg:mx-0 lg:max-w-xs"
        >
          Looks right
        </button>
      </div>
    </>
  );
}

function Shares({ view, split, onOpen }: { view: View; split: Split; onOpen: (opened: Opened) => void }) {
  const { draft, sums } = view;
  const amounts = Object.fromEntries(sums.people.map((person) => [person.id, person.amount]));
  const billed = draft.total ?? sums.lines_total;

  return (
    <>
      <Heading end={<Share view={view} />}>{draft.place || "Your bill"}</Heading>
      <div className="grid items-start gap-x-14 gap-y-3 pb-72 lg:grid-cols-[1.45fr_1fr] lg:pb-0">
        <div className="lg:sticky lg:top-20 lg:order-2">
          <section aria-label="Each person’s share" className="rounded-sheet bg-well px-5 pt-4 pb-2">
            <div className="flex items-start justify-between gap-4">
              <p className="text-muted">
                To split{" "}
                {billed !== sums.total && (
                  <s>
                    <span className="sr-only">instead of </span>
                    {rupees(billed)}
                  </s>
                )}
                <span className="block text-4xl/10 font-medium tracking-tight text-text tabular-nums lg:text-5xl/13">
                  {rupees(sums.total)}
                </span>
              </p>
              {sums.unassigned > 0 && sums.unassigned < sums.total && (
                <p className="text-right text-accent">
                  Left to split
                  <span className="block text-xl/10 font-medium tabular-nums lg:text-2xl/13">{rupees(sums.unassigned)}</span>
                </p>
              )}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-6">
              {draft.people.map((person) => (
                <li key={person.id} className="border-t border-line">
                  <button
                    type="button"
                    onClick={() => onOpen({ what: "person", id: person.id })}
                    className="group w-full py-1.5 text-left"
                  >
                    <span className="block truncate text-muted group-hover:text-text">{person.name}</span>
                    <span className="block text-xl/6 font-medium tabular-nums">{rupees(amounts[person.id] ?? 0)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <Dock view={view} split={split} />
        </div>
        <Bill view={view} onOpen={onOpen} />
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
    <button type="button" onClick={share} className="flex h-11 items-center gap-2 rounded-full bg-raised px-4 font-medium hover:opacity-80">
      <Share2 className="size-5" strokeWidth={1.75} aria-hidden="true" />
      <span role="status">{copied ? "Copied" : "Share"}</span>
    </button>
  );
}
