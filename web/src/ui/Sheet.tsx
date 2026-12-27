import { X } from "lucide-react";
import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useId, useRef, useState } from "react";

import { mainButton, RoundButton } from "./buttons";

/** Resolves to what went wrong, or "" once it's saved. */
export type Saving = Promise<string>;

const Finish = createContext<(saving: Saving) => void>(() => undefined);
/** For other buttons inside a sheet that save and close it. */
export const useFinish = () => useContext(Finish);

/** A form that slides up on a phone and sits in the middle on a bigger screen.
 *
 * `onSave` returns nothing when a field needs fixing. The sheet stays open until the save has
 * worked, so nothing typed is lost. Closing any other way changes nothing. */
export function Sheet({
  title,
  save = "Save",
  onSave,
  onClose,
  children,
}: {
  title: string;
  save?: string;
  /** Without it there's nothing to save, only to look at. */
  onSave?: () => Saving | undefined;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  // Selecting text can end outside the sheet, and that isn't a click on the backdrop
  const pressedOutside = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const saving = busy ? undefined : onSave?.();
    if (saving) finish(saving);
    // Straight to the first thing to fix, once it's marked
    else setTimeout(() => dialog.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  }

  async function finish(saving: Saving) {
    setBusy(true);
    const problem = await saving;
    setBusy(false);
    setProblem(problem);
    if (!problem) dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === dialog.current;
      }}
      onClick={(event) => pressedOutside.current && event.target === dialog.current && dialog.current.close()}
      className="mx-auto mt-auto max-h-[88dvh] w-full max-w-110 scroll-pb-24 overflow-y-auto overscroll-contain rounded-t-sheet bg-sheet text-text transition-[translate,opacity] duration-300 ease-(--ease-sheet) backdrop:bg-scrim starting:translate-y-12 starting:opacity-0 sm:mb-auto sm:rounded-sheet sm:shadow-paper"
    >
      <form onSubmit={submit} className="px-5 pt-5" noValidate>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="min-w-0 pt-1.5 text-2xl/8 font-bold tracking-tight break-words">
            {title}
          </h2>
          <RoundButton label="Close" icon={X} look="clear" className="-mr-2 text-muted hover:text-text" onClick={() => dialog.current?.close()} />
        </div>
        <Finish value={finish}>{children}</Finish>
        {/* The gap above it leaves room for the ring around the last field */}
        <div className="sticky bottom-0 mt-2 bg-sheet pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {problem && (
            <p role="alert" className="mb-3 text-money-owed">
              {problem}
            </p>
          )}
          {onSave && (
            <button type="submit" disabled={busy} className={mainButton}>
              {save}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
