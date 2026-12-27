import { useState } from "react";
import { inWords, startSample, startSplit, type View } from "@shared/server";

import { useGo } from "../ui/Page";
import { photos, prepare } from "./photo";

/** The ways to begin a bill. Each one opens it once the server has it. */
export function useBill({ group, replace }: { group?: string; replace?: boolean } = {}) {
  const go = useGo();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(begin: () => Promise<View>) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const { id } = await begin();
      go(`/split/${id}`, { replace });
    } catch (error) {
      setProblem(inWords(error));
      setBusy(false);
    }
  }

  return {
    problem,
    busy,
    read: (getFile: () => File | Promise<File>) =>
      open(async () => {
        const file = await getFile();
        const view = await startSplit(await prepare(file), group);
        photos.set(view.id, { url: URL.createObjectURL(file), isPdf: file.type === "application/pdf" });
        return view;
      }),
    typeIn: () => open(() => startSplit(undefined, group)),
    trySample: () => open(startSample),
  };
}

export type Billing = ReturnType<typeof useBill>;
