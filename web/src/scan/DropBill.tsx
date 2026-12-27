import { ImageUp } from "lucide-react";
import { type ChangeEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { QuietButton } from "../ui/buttons";
import type { Billing } from "./useBill";

/** For a computer: a bill picked here, or dropped or pasted anywhere on the page. */
export function DropBill({ bill, children, className = "" }: { bill: Billing; children?: ReactNode; className?: string }) {
  const chooser = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);

  const latest = useRef(bill.read);
  latest.current = bill.read;
  useEffect(() => {
    function take(files?: FileList) {
      const [file] = files ?? [];
      if (file && !document.querySelector("dialog[open]")) latest.current(() => file);
    }
    const listening = new AbortController();
    const { signal } = listening;
    document.addEventListener("paste", ({ clipboardData }) => take(clipboardData?.files), { signal });

    // On the whole page: a photo that lands beside the box would open in its place
    function onDrag(event: DragEvent) {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setIsOver(event.type === "dragover");
      if (event.type === "drop") take(event.dataTransfer.files);
    }
    document.addEventListener("dragover", onDrag, { signal });
    document.addEventListener("drop", onDrag, { signal });
    document.addEventListener("dragleave", ({ relatedTarget }) => !relatedTarget && setIsOver(false), { signal });
    return () => listening.abort();
  }, []);

  function pick({ target }: ChangeEvent<HTMLInputElement>) {
    const [file] = target.files ?? [];
    target.value = "";
    if (file) bill.read(() => file);
  }

  return (
    <section
      aria-label="Split a bill"
      className={`rounded-paper border-2 border-dashed p-6 transition-colors duration-150 ${isOver ? "border-brand bg-raised" : "border-tear"} ${className}`}
    >
      <div className="flex items-start gap-4">
        <ImageUp className="mt-0.5 size-7 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <div>
          <h2 className="text-xl/7 font-semibold">{isOver ? "Let go to read it" : "Drop a bill here"}</h2>
          <p role={bill.problem ? "alert" : "status"} className={bill.problem ? "text-money-owed" : "text-muted"}>
            {bill.problem || (bill.busy ? "Sending the bill…" : "A photo, screenshot or PDF. Pasting one works too.")}
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <QuietButton onClick={() => chooser.current?.click()} disabled={bill.busy}>
          Choose a file
        </QuietButton>
        <QuietButton onClick={bill.typeIn} disabled={bill.busy}>
          Type a bill in
        </QuietButton>
        {children}
      </div>
      <input ref={chooser} type="file" accept="image/*,application/pdf" onChange={pick} className="hidden" aria-label="Photo or PDF of the bill" />
    </section>
  );
}
