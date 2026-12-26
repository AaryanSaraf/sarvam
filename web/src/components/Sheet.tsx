import { X } from "lucide-react";
import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useId, useRef, useState } from "react";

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
  onSave: () => Saving | undefined;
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
    const saving = busy ? undefined : onSave();
    if (saving) finish(saving);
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
      className="mx-auto mt-auto max-h-[88dvh] w-full max-w-lg scroll-pb-24 overflow-y-auto overscroll-contain rounded-t-sheet bg-sheet text-text transition-[translate,opacity] duration-300 ease-(--ease-sheet) backdrop:bg-black/60 starting:translate-y-12 starting:opacity-0 sm:mb-auto sm:rounded-sheet"
    >
      <form onSubmit={submit} className="px-5 pt-5" noValidate>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="min-w-0 pt-1.5 text-2xl/8 font-semibold tracking-tight break-words">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
            className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-text"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <Finish value={finish}>{children}</Finish>
        <div className="sticky bottom-0 bg-sheet pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {problem && (
            <p role="alert" className="mb-3 text-money-owed">
              {problem}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="h-13 w-full rounded-full bg-text text-lg font-medium text-background hover:opacity-85 disabled:opacity-50"
          >
            {save}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function Field({
  label,
  value,
  onChange,
  problem,
  autoFocus,
  onEnter,
  ...input
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem?: string;
  autoFocus?: boolean;
  /** Instead of saving the whole form. */
  onEnter?: () => void;
  inputMode?: "decimal" | "numeric";
  maxLength?: number;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={input.className}>
      <label htmlFor={id} className="mb-1.5 block text-muted">
        {label}
      </label>
      <input
        {...input}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!onEnter || event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onEnter();
        }}
        autoComplete="off"
        data-autofocus={autoFocus || undefined}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        className="h-12 w-full min-w-0 rounded-xl bg-raised px-4 text-lg placeholder:text-muted aria-invalid:outline-2 aria-invalid:outline-money-owed"
      />
      {problem && (
        <p id={`${id}-problem`} className="mt-1.5 text-money-owed">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Pick one of a few. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Partial<Record<T, string>>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(options) as [T, string][]).map(([option, shown]) => (
          <label key={option} className={pill}>
            <input
              type="radio"
              name={name}
              checked={option === value}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {shown}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A label around a radio button or checkbox. */
export const pill =
  "flex h-11 cursor-pointer items-center rounded-full bg-raised px-4 font-medium has-checked:bg-text has-checked:text-background has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent";
