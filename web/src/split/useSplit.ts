import { useEffect, useState } from "react";
import { type Draft, getSplit, inWords, Problem, saveSplit, saySplit, undoSplit, type View } from "./api";

export type Split = ReturnType<typeof useSplit>;

/** One split, kept in step with the server. Every sum comes from there. */
export function useSplit(id: string) {
  const [view, setView] = useState<View>();
  const [problem, setProblem] = useState("");
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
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
  }, [id]);

  async function change(action: () => Promise<View>): Promise<{ view?: View; problem: string; status?: number }> {
    setBusy(true);
    setProblem("");
    try {
      const latest = await action();
      setView(latest);
      return { view: latest, problem: "" };
    } catch (error) {
      const status = error instanceof Problem ? error.status : undefined;
      if (status === 409) {
        const latest = await getSplit(id).catch(() => undefined);
        if (latest) setView(latest);
      }
      return { problem: inWords(error), status };
    } finally {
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
    problem,
    missing,
    busy,
    /** `from` is the split as it was when they began editing, so the server can tell if it has moved on.
     * Resolves to what went wrong, or "". */
    async save(draft: Draft, from: View): Promise<string> {
      const { problem, status } = await change(() => saveSplit(from, draft, from.stage === "split" ? "split" : "check"));
      return status === 409 ? "This split changed while you were editing. Close this and try again." : problem;
    },
    confirm: () => view && changeAndTell(() => saveSplit(view, view.draft, "split")),
    undo: () => changeAndTell(() => undoSplit(id)),
    say: (text: string) => changeAndTell(() => saySplit(id, text)),
  };
}
