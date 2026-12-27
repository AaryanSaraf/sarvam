import { History, Image, PencilLine } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { mainButton, RoundButton, row } from "../components/buttons";
import { Coin } from "../components/Coin";
import { Face } from "../components/Face";
import { Sheet } from "../components/Sheet";
import { rupees } from "../money";
import { type Earlier, getEarlier, inWords, startSplit } from "../split/api";
import { photos, prepare } from "../split/photo";
import { useCamera } from "../split/useCamera";
import { Corners, Viewfinder } from "../split/Viewfinder";

// A laptop's camera can't get close enough to read a bill
const onPhone = matchMedia("(pointer: coarse)").matches;

/** Where the app opens: point it at a bill. */
export function Scan() {
  const [, navigate] = useLocation();
  const camera = useCamera(onPhone);
  const chooser = useRef<HTMLInputElement>(null);
  const phoneCamera = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [earlier, setEarlier] = useState<Earlier[]>([]);
  const [showEarlier, setShowEarlier] = useState(false);

  useEffect(() => {
    getEarlier().then(setEarlier, () => undefined);
  }, []);

  /** Without a file, an empty bill to fill in by hand. */
  async function start(getFile?: () => Promise<File>) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const file = await getFile?.();
      const { id } = await startSplit(file && (await prepare(file)));
      if (file) photos.set(id, { url: URL.createObjectURL(file), isPdf: file.type === "application/pdf" });
      navigate(`/split/${id}`);
    } catch (error) {
      setProblem(inWords(error));
      setBusy(false);
    }
  }

  async function shoot() {
    if (camera.isOpen) start(camera.take);
    // The phone's own camera app needs no permission
    else if (!(await camera.open())) phoneCamera.current?.click();
  }

  function picked(input: HTMLInputElement) {
    const [file] = input.files ?? [];
    input.value = "";
    if (file) start(async () => file);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const [file] = event.dataTransfer.files;
    if (file) start(async () => file);
  }

  const hint = camera.isOpen
    ? "Fit the whole bill in, down to the total"
    : onPhone
      ? "Tap to open the camera"
      : "Drop the bill here, or choose it";

  return (
    <div
      className="size-full"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <Viewfinder
        header={
          <>
            <span className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
              <Coin className="size-8" />
              <span className="pt-0.5">PaiSay</span>
            </span>
            {earlier.length > 0 && (
              <RoundButton label="Earlier bills" icon={History} look="voice" onClick={() => setShowEarlier(true)} />
            )}
          </>
        }
        panel={
          <>
            <p role={problem ? "alert" : "status"} className="mb-4 text-center text-balance">
              {problem || (busy ? "Sending the bill…" : hint)}
            </p>
            <div className="flex items-center justify-between gap-4">
              {onPhone && (
                <RoundButton
                  label="Choose a photo or PDF"
                  icon={Image}
                  look="voice"
                  size="large"
                  disabled={busy}
                  onClick={() => chooser.current?.click()}
                />
              )}
              {onPhone ? (
                <button
                  type="button"
                  onClick={shoot}
                  disabled={busy}
                  aria-label={camera.isOpen ? "Take the photo" : "Open the camera"}
                  className="size-[min(5rem,25vw)] shrink-0 rounded-full border-5 border-on-voice bg-brand bg-clip-content p-1 transition-transform duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-50"
                />
              ) : (
                <button type="button" onClick={() => chooser.current?.click()} disabled={busy} className={mainButton}>
                  Choose a photo or PDF
                </button>
              )}
              <RoundButton
                label="Enter the bill by hand"
                icon={PencilLine}
                look="voice"
                size="large"
                disabled={busy}
                onClick={() => start()}
              />
            </div>
            <input
              ref={chooser}
              type="file"
              accept="image/*,application/pdf"
              onChange={(event) => picked(event.target)}
              className="hidden"
              aria-label="Photo or PDF of the bill"
            />
            <input
              ref={phoneCamera}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => picked(event.target)}
              className="hidden"
              aria-label="Photo of the bill"
            />
          </>
        }
      >
        <video
          ref={camera.video}
          muted
          playsInline
          aria-label="What the camera sees"
          className={`absolute inset-0 size-full object-cover ${camera.isOpen ? "" : "invisible"}`}
        />
        <Corners>
          {camera.isOpen ? (
            <h1 className="sr-only">Scan the bill</h1>
          ) : (
            <div className={`px-4 transition-transform duration-300 ease-(--ease-settle) ${dragging ? "scale-105" : ""}`}>
              <h1 className="mx-auto max-w-68 text-center text-[min(2rem,9vw)]/[1.19] font-bold tracking-tight text-balance">
                Scan a bill, then say who had what
              </h1>
              <Example />
            </div>
          )}
        </Corners>
      </Viewfinder>
      {showEarlier && <EarlierBills bills={earlier} onClose={() => setShowEarlier(false)} />}
    </div>
  );
}

const friends = [
  { id: "me", name: "You", face: "crop" },
  { id: "p2", name: "Rahul", face: "beard" },
  { id: "p3", name: "Priya", face: "long" },
  { id: "p4", name: "Karan", face: "curls" },
] as const;

/** A bill without words, with faces landing on it: what this app does. */
function Example() {
  const lines = [
    ["w-28", friends],
    ["w-36", [friends[1]]],
    ["w-20", [friends[0], friends[2]]],
    ["w-24", [friends[3]]],
  ] as const;
  return (
    <div aria-hidden="true" className="mx-auto mt-7 w-62 rounded-2xl bg-sheet px-4 py-1.5 [@media(max-height:42rem)]:hidden">
      {lines.map(([width, people], row) => (
        <div key={width} className="flex h-11 items-center justify-between border-b border-dashed border-tear last:border-0">
          <span className={`h-2.5 rounded-full bg-line ${width}`} />
          <span className="flex">
            {people.map((person, i) => (
              <span
                key={person.id}
                className="-ml-1.5 animate-land rounded-full ring-2 ring-sheet"
                style={{ animationDelay: `${300 + row * 350 + i * 80}ms` }}
              >
                <Face person={person} className="size-7" />
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

function EarlierBills({ bills, onClose }: { bills: Earlier[]; onClose: () => void }) {
  return (
    <Sheet title="Earlier bills" onClose={onClose}>
      <ul>
        {bills.map((bill) => (
          <li key={bill.id} className="border-b border-line last:border-0">
            <Link
              href={`/split/${bill.id}`}
              className={`${row} flex min-h-16 items-center gap-4 py-2`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg/6 font-semibold">{bill.place || "Bill"}</span>
                <span className="block truncate text-[0.9375rem]/5 text-muted">{when(bill)}</span>
              </span>
              <span className="text-lg/6 font-semibold tabular-nums">{rupees(bill.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function when({ created_at, people }: Earlier): string {
  const day = new Date(created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return people.length ? `${day}, with ${people.join(", ")}` : day;
}
