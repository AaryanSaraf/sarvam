import { ReceiptText } from "lucide-react";
import { type DragEvent, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { IconTile, Row } from "../components/parts";
import { rupees } from "../money";
import { type Earlier, getEarlier, inWords, startSplit } from "../split/api";
import { photos, prepare } from "../split/photo";

/** Pick a bill, or go back to one from before. */
export function StartSplit() {
  const [, navigate] = useLocation();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [earlier, setEarlier] = useState<Earlier[]>([]);

  useEffect(() => {
    getEarlier().then(setEarlier, () => undefined);
  }, []);

  async function start(file?: File) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const { id } = await startSplit(file && (await prepare(file)));
      if (file) photos.set(id, { url: URL.createObjectURL(file), isPdf: file.type === "application/pdf" });
      navigate(`/split/${id}`);
    } catch (error) {
      setProblem(inWords(error));
      setBusy(false);
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const [file] = event.dataTransfer.files;
    if (file) start(file);
  }

  return (
    <>
      <section
        aria-labelledby="split-title"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={`grid gap-8 overflow-hidden rounded-sheet bg-well p-5 outline-2 outline-offset-2 sm:grid-cols-[1.2fr_1fr] lg:p-7 ${dragging ? "outline-accent" : "outline-transparent"}`}
      >
        <div>
          <h1 id="split-title" className="font-display text-5xl/none tracking-tight text-balance lg:text-6xl/none">
            Scan the bill, then say who had what
          </h1>
          <p className="mt-4 max-w-md text-lg text-muted">
            Talk the way you would to a friend, in English or ten Indian languages. Mention discounts and cashback too.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <PickFile capture onPick={start} disabled={busy} className="hidden bg-text text-background pointer-coarse:flex">
              Take a photo
            </PickFile>
            <PickFile
              onPick={start}
              disabled={busy}
              className="bg-text text-background pointer-coarse:bg-raised pointer-coarse:text-text"
            >
              Choose a photo or PDF
            </PickFile>
            <button type="button" onClick={() => start()} disabled={busy} className="h-13 px-6 text-lg font-medium underline-offset-4 hover:underline">
              Enter it by hand
            </button>
          </div>
          <p role={problem ? "alert" : "status"} className={`mt-3 empty:hidden ${problem ? "text-money-owed" : "text-muted"}`}>
            {problem || (busy && "Sending the bill…")}
          </p>
        </div>
        <Sample />
      </section>
      {earlier.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold tracking-tight">Earlier splits</h2>
          <ul>
            {earlier.map((split) => (
              <Row
                key={split.id}
                to={`/split/${split.id}`}
                start={<IconTile icon={ReceiptText} />}
                name={split.place || "Bill"}
                detail={[
                  new Date(split.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
                  split.people.length > 0 && `with ${split.people.join(", ")}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                end={rupees(split.total)}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function PickFile({
  capture,
  onPick,
  disabled,
  className,
  children,
}: {
  capture?: boolean;
  onPick: (file: File) => void;
  disabled: boolean;
  className: string;
  children: string;
}) {
  return (
    <label
      className={`flex h-13 cursor-pointer items-center rounded-full px-6 text-lg font-medium hover:opacity-85 has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${className}`}
    >
      {children}
      <input
        type="file"
        accept={capture ? "image/*" : "image/*,application/pdf"}
        capture={capture ? "environment" : undefined}
        disabled={disabled}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) onPick(file);
        }}
        className="sr-only"
      />
    </label>
  );
}

/** A small bill with names written on it, to show what this makes. */
function Sample() {
  const lines = [
    ["Masala Dosa", 120_00, ["Neha"]],
    ["Filter Coffee", 90_00, ["Me", "Vikram"]],
    ["Veg Momos", 160_00, ["Everyone"]],
  ] as const;
  return (
    <div aria-hidden="true" className="torn -mb-10 rotate-2 self-end rounded-t-xl bg-sheet px-5 pt-3 pb-14">
      {lines.map(([name, amount, people]) => (
        <div key={name} className="border-b border-line py-2.5">
          <div className="flex justify-between gap-4 font-medium">
            <span>{name}</span>
            <span>{rupees(amount)}</span>
          </div>
          <div className="mt-1 flex gap-1.5 text-sm">
            {people.map((person) => (
              <span key={person} className="rounded-full bg-accent px-2 py-0.5 text-on-accent">
                {person}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
