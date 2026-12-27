import { useEffect, useRef, useState } from "react";

import { changeSplit, type Draft, getSplit, inWords, keepSplit, type Preview, previewSplit, Problem, saySplit, type Sums, undoSplit, type View } from "../server";

export type Split = ReturnType<typeof useSplit>;

/** One split, kept in step with the server. Every sum comes from there. */
export function useSplit(id: string, first?: View) {
  const [view, setView] = useState(first);
  /** What everything they've said so far comes to, while they're still talking. */
  const [preview, setPreview] = useState<Preview>();
  /** Everyone's amounts before the last thing they said. */
  const [was, setWas] = useState<Sums>();
  const [problem, setProblem] = useState("");
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);
  const reading = !view || view.stage === "reading";

  useEffect(() => {
    if (!reading) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function load() {
      try {
        const latest = await getSplit(id);
        if (stopped) return;
        setView(latest);
        setProblem("");
        if (latest.stage === "reading") timer = setTimeout(load, 1000);
      } catch (error) {
        if (stopped) return;
        const gone = error instanceof Problem && (error.status === 404 || error.status === 422);
        setMissing(gone);
        setProblem(inWords(error));
        if (!gone) timer = setTimeout(load, 3000);
      }
    }
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, reading]);

  function forgetPreview() {
    asked.current++;
    setPreview(undefined);
  }

  async function change(action: () => Promise<View>): Promise<{ view?: View; problem: string; status?: number }> {
    setBusy(true);
    setProblem("");
    try {
      const latest = await action();
      setView(latest);
      setWas(undefined);
      return { view: latest, problem: "" };
    } catch (error) {
      const status = error instanceof Problem ? error.status : undefined;
      if (status === 409) {
        const latest = await getSplit(id).catch(() => undefined);
        if (latest) setView(latest);
      }
      return { problem: inWords(error), status };
    } finally {
      forgetPreview();
      setBusy(false);
    }
  }

  async function changeAndTell(action: () => Promise<View>): Promise<View | undefined> {
    const changed = await change(action);
    setProblem(changed.problem);
    return changed.view;
  }

  return {
    view,
    preview,
    was,
    problem,
    missing,
    busy,
    forgetPreview,
    /** Shows what they've said so far. When previews overtake each other, the last one asked for wins. */
    async show(all: string) {
      const mine = ++asked.current;
      const latest = await previewSplit(id, all).catch(() => undefined);
      if (latest && mine === asked.current) setPreview(latest);
    },
    /** `from` is the split as it was when they began editing, so the server can tell if it has moved on.
     * Resolves to what went wrong, or "". */
    async edit(draft: Draft, from: View): Promise<string> {
      const { problem, status } = await change(() => changeSplit(from, draft, from.stage === "split" ? "split" : "check"));
      return status === 409 ? "This split changed while you were editing. Close this and try again." : problem;
    },
    /** The bill is right, so on to who had what. */
    confirm: async () => view && changeAndTell(() => changeSplit(view, view.draft, "split")),
    keep: async () => view && changeAndTell(() => keepSplit(view)),
    undo: () => changeAndTell(() => undoSplit(id)),
    async say(text: string): Promise<{ answer?: View; problem: string }> {
      const before = view?.sums;
      const { view: answer, problem } = await change(() => saySplit(id, text));
      setWas(answer && before);
      return { answer, problem };
    },
  };
}
