import { useEffect, useRef, useState } from "react";

import { mentioned } from "./mentions.ts";
import {
  changeSplit,
  type Draft,
  type Friend,
  getAlike,
  getSplit,
  inWords,
  keepSplit,
  type Preview,
  previewSplit,
  Problem,
  saySplit,
  type Sums,
  undoSplit,
  type View,
} from "./server.ts";
import type { Reply, Talking } from "./useTalk.ts";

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

/** What we said last, or would ask now. */
export function lastReply({ draft, sums, talk, next, saved }: View): Reply & { canSave: boolean } {
  const topic = talk.reply ? talk.topic : next.topic;
  const owed = !!draft.paid_by && sums.people.some((person) => person.amount && person.id !== draft.paid_by);
  const canSave = topic === "done" && owed && saved !== "yes";
  // Unless they've just said something that changed nothing, which they need to know
  const isMissed = talk.heard && talk.topic !== "saved" && !talk.changed.length;
  const text = saved === "yes" && !isMissed ? "This one’s saved. Say it if something should change." : talk.reply || next.text;
  return { text, asks: topic !== "saved" && (topic !== "done" || canSave), offers: canSave, canSave };
}

/** Friends that the new people on it could be, by their id. Asked for again when somebody new turns up. */
export function useAlike({ id, draft, knows }: View): Record<string, Friend[]> {
  const [alike, setAlike] = useState<Record<string, Friend[]>>({});
  const newcomers = draft.people.filter((person) => knows[person.id] === "new").map((person) => `${person.id} ${person.name}`);
  const who = newcomers.join();
  useEffect(() => {
    setAlike({});
    if (!who) return;
    let isGone = false;
    // It's only a hint, so without an answer there just isn't one
    getAlike(id).then((found) => !isGone && setAlike(found), () => undefined);
    return () => {
      isGone = true;
    };
  }, [id, who]);
  return alike;
}

/** The ids to point out: what's being said now, what's being asked about, or what just changed. */
export function useMarked(view: View, { preview }: Split, { phase, words }: Pick<Talking, "phase" | "words">) {
  const { draft } = preview ?? view;
  // An open microphone that nobody has answered yet leaves everything as it was
  const isTalking = (phase === "listening" && words.now !== "") || phase === "finishing" || phase === "thinking";
  // Before anyone has said anything, asking on every line is only noise
  const hasBegun = view.draft.items.some((item) => Object.keys(item.had).length);
  const asking = hasBegun && view.talk.topic !== "unclear" ? view.next.about : [];
  const named = isTalking ? mentioned(words.now, draft.items) : [];
  // The clean words after a pause can be in another script, so the last dishes stay lit until the split is back
  const lastNamed = useRef<{ dishes: string[]; preview?: Preview }>({ dishes: [] });
  if (!isTalking) lastNamed.current = { dishes: [] };
  else if (named.length) lastNamed.current = { dishes: named, preview };
  const heard = lastNamed.current.preview === preview ? lastNamed.current.dishes : [];
  const marked = isTalking ? (heard.length ? heard : (preview?.changed ?? [])) : asking.length ? asking : view.talk.changed;
  return { marked, isTalking, isAsking: !isTalking && asking.length > 0 };
}
