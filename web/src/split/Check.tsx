import { howItAddsUp } from "@shared/edits";

import { photos } from "../scan/photo";
import { mainButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Header } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { Bill } from "./Bill";
import { SeePhoto } from "./SeePhoto";
import type { StageProps } from "./SplitPage";

/** Only for a bill whose lines don't add up to its total, or that's being typed in. */
export function Check({ view, split, onOpen, back }: StageProps) {
  const isWide = useIsWide();
  const photo = isWide ? photos.get(view.id) : undefined;
  const problem = split.problem || view.problem;
  const { isEmpty, isOff, text, detail } = howItAddsUp(view);

  return (
    <>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Header title="Check the bill" back={{ to: back }} className={photo ? "wide:px-6" : "max-w-2xl"}>
          <SeePhoto id={view.id} />
        </Header>
        <div className="flex min-h-0 flex-1 justify-center gap-6 wide:px-6">
          {photo && (
            <div className="min-w-0 flex-1 overflow-y-auto rounded-t-paper bg-raised">
              {photo.isPdf ? <iframe src={photo.url} title="The bill you sent" className="size-full" /> : <img src={photo.url} alt="The bill you sent" className="w-full" />}
            </div>
          )}
          <div className="min-h-0 max-w-2xl min-w-0 flex-1 overflow-y-auto px-3 pt-1">
            <Bill draft={view.draft} sums={view.sums} marked={[]} checking onOpen={onOpen} />
          </div>
        </div>
      </main>
      <section
        aria-label="Does it add up?"
        className="relative z-10 max-h-[65dvh] flex-none overflow-y-auto bg-background px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] beside:max-h-full beside:w-88 beside:self-end wide:w-80 wide:self-stretch wide:border-l wide:border-line wide:pt-8 xl:w-96"
      >
        <div className="mb-4 flex items-start gap-3.5 wide:mb-7">
          <Coin mood="quiet" />
          <div>
            <p role={problem ? "alert" : "status"} className="pt-1 text-xl/7 font-semibold tracking-tight text-balance">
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
            {isOff ? "Go on anyway" : "Looks right"}
          </button>
        )}
      </section>
    </>
  );
}
