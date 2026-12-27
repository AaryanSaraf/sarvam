import { useEffect, useRef, useState } from "react";
import { Problem } from "./api";

/** The camera inside the page. It opens when asked, or by itself once it's been allowed before. */
export function useCamera(wanted: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>(undefined);
  const gone = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  /** False when there's no camera to use, or it isn't allowed. */
  async function open(): Promise<boolean> {
    if (!navigator.mediaDevices || !video.current) return false;
    try {
      const opened = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 3840 }, height: { ideal: 2160 } },
      });
      if (gone.current) {
        for (const track of opened.getTracks()) track.stop();
        return true;
      }
      stream.current = opened;
      video.current.srcObject = opened;
      await video.current.play();
      setIsOpen(true);
      return true;
    } catch {
      return false;
    }
  }

  /** What the camera sees now, all of it, even what's cut off on screen. */
  async function take(): Promise<File> {
    const canvas = document.createElement("canvas");
    canvas.width = video.current?.videoWidth ?? 0;
    canvas.height = video.current?.videoHeight ?? 0;
    if (video.current) canvas.getContext("2d")?.drawImage(video.current, 0, 0);
    const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
    if (!picture) throw new Problem("The camera didn’t give a picture. Try again, or choose a photo.");
    return new File([picture], "bill.jpg", { type: "image/jpeg" });
  }

  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    gone.current = false;
    if (wanted)
      navigator.permissions
        ?.query({ name: "camera" as PermissionName })
        .then((camera) => camera.state === "granted" && !gone.current && latest.current(), () => undefined);
    return () => {
      gone.current = true;
      for (const track of stream.current?.getTracks() ?? []) track.stop();
    };
  }, [wanted]);

  return { video, isOpen, open, take };
}
