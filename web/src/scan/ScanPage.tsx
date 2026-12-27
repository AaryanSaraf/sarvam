import { Image, Mic, PencilLine, X } from "lucide-react";
import { type ChangeEvent, useRef } from "react";

import { quietButton, RoundButton, RoundLink } from "../ui/buttons";
import { Header, useBack, useGo, useTitle } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { DropBill } from "./DropBill";
import { useBill } from "./useBill";
import { useCamera } from "./useCamera";
import { Corners, Viewfinder } from "./Viewfinder";

/** Getting a bill in: with the camera on a phone, and as a file on a computer. */
export function ScanPage({ group }: { group?: string }) {
  useTitle("Scan a bill");
  const { to: back } = useBack(group ? `/groups/${group}` : "/");
  return useIsWide() ? <FromAFile group={group} back={back} /> : <WithTheCamera group={group} back={back} />;
}

type Props = { group?: string; back: string };

function FromAFile({ group, back }: Props) {
  const bill = useBill({ group, replace: true });
  return (
    <main className="mx-auto flex h-full w-full max-w-2xl flex-col">
      <Header title="Split a bill" back={{ to: back }} className="" />
      <DropBill bill={bill} className="mx-4 mt-2 bg-sheet py-14 shadow-paper" />
    </main>
  );
}

function WithTheCamera({ group, back }: Props) {
  const go = useGo();
  const bill = useBill({ group, replace: true });
  const camera = useCamera();
  const chooser = useRef<HTMLInputElement>(null);
  const phoneCamera = useRef<HTMLInputElement>(null);

  async function shoot() {
    if (camera.isOpen) bill.read(camera.take);
    // The phone's own camera app needs no permission
    else if (!(await camera.open())) phoneCamera.current?.click();
  }
  function pick({ target }: ChangeEvent<HTMLInputElement>) {
    const [file] = target.files ?? [];
    target.value = "";
    if (file) bill.read(() => file);
  }

  const hint = camera.isOpen ? "Fit the whole bill in, down to the total" : "Tap to open the camera";
  return (
    <Viewfinder
      header={
        <>
          <RoundLink to={back} label="Close" icon={X} look="voice" />
          <h1 className="flex-1 pt-0.5 text-center text-[1.1875rem]/6.5 font-semibold">Scan the bill</h1>
          <RoundButton label="Type the bill in" icon={PencilLine} look="voice" disabled={bill.busy} onClick={bill.typeIn} />
        </>
      }
      panel={
        <>
          <p role={bill.problem ? "alert" : "status"} className="mb-4 text-center text-balance">
            {bill.problem || (bill.busy ? "Sending the bill…" : hint)}
          </p>
          <div className="flex items-center justify-between gap-4">
            <RoundButton label="Choose a photo or PDF" icon={Image} look="voice" size="large" disabled={bill.busy} onClick={() => chooser.current?.click()} />
            <button
              type="button"
              onClick={shoot}
              disabled={bill.busy}
              aria-label={camera.isOpen ? "Take the photo" : "Open the camera"}
              className="size-[min(5rem,25vw)] shrink-0 rounded-full border-5 border-on-voice bg-brand bg-clip-content p-1 transition-[scale] duration-200 ease-(--ease-settle) active:scale-95 disabled:opacity-50"
            />
            <RoundButton label="No bill, just say it" icon={Mic} look="voice" size="large" disabled={bill.busy} onClick={() => go(back, { replace: true, listen: true })} />
          </div>
          <input ref={chooser} type="file" accept="image/*,application/pdf" onChange={pick} className="hidden" aria-label="Photo or PDF of the bill" />
          <input ref={phoneCamera} type="file" accept="image/*" capture="environment" onChange={pick} className="hidden" aria-label="Photo of the bill" />
        </>
      }
    >
      <video ref={camera.video} muted playsInline aria-label="What the camera sees" className={`absolute inset-0 size-full object-cover ${camera.isOpen ? "" : "invisible"}`} />
      <Corners>
        {!camera.isOpen && (
          <button type="button" onClick={() => camera.open()} className={`${quietButton} pointer-events-auto text-text`}>
            Open the camera
          </button>
        )}
      </Corners>
    </Viewfinder>
  );
}
