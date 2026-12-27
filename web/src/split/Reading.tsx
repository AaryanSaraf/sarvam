import { X } from "lucide-react";
import { useEffect, useState } from "react";

import { photos } from "../scan/photo";
import { Corners, Viewfinder } from "../scan/Viewfinder";
import { RoundLink } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { useTitle } from "../ui/Page";

/** While the server reads the photo. */
export function Reading({ id, problem, back }: { id: string; problem: string; back: string }) {
  const [isSlow, setIsSlow] = useState(false);
  const photo = photos.get(id);
  useTitle("Reading the bill");
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Viewfinder
      header={<RoundLink to={back} label="Stop and go back" icon={X} look="voice" />}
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
      {photo && !photo.isPdf && <img src={photo.url} alt="The bill you scanned" className="absolute inset-0 size-full object-cover wide:object-contain" />}
      <Corners>
        <span className="absolute inset-x-2 top-0 h-0.75 animate-scan rounded-full bg-brand" />
      </Corners>
    </Viewfinder>
  );
}
