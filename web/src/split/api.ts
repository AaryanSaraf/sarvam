import type { FaceName } from "../components/Face";
import type { Had } from "./units";

/* The shapes in server/splits. Money is whole paise. */
export type Person = { id: string; name: string; face: FaceName | null };
export type Item = { id: string; name: string; quantity: number; amount: number; had: Had };
export type ExtraKind = "charge" | "discount" | "tip" | "cashback";
export type Extra = {
  id: string;
  kind: ExtraKind;
  name: string;
  amount: number | null;
  percent: string | null;
  up_to: number | null;
  equally: boolean;
  people: string[];
  printed: boolean;
};
export type Draft = {
  place: string;
  people: Person[];
  items: Item[];
  extras: Extra[];
  total: number | null;
  paid: number | null;
  paid_by: string | null;
};
export type Line = { id: string; amount: number };
export type Sums = {
  lines_total: number;
  total: number;
  unassigned: number;
  people: { id: string; amount: number; lines: Line[] }[];
  items: { id: string; left: string; over: string }[];
  extras: Line[];
};
export type Topic = "unclear" | "start" | "over" | "left" | "paid" | "payer" | "done";
export type Talk = {
  heard: string;
  reply: string;
  language: string;
  topic: Topic | null;
  changed: string[];
};
export type View = {
  id: string;
  version: number;
  stage: "reading" | "check" | "split";
  problem: string | null;
  draft: Draft;
  sums: Sums;
  talk: Talk;
  /** What we'd ask now, in English, and the ids of the dishes it's about. */
  next: { topic: Topic; text: string; about: string[] };
  can_undo: boolean;
};
export type Earlier = { id: string; created_at: string; place: string; total: number; people: string[] };

/** Something went wrong, in words to show the person. */
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

export function inWords(error: unknown): string {
  return error instanceof Problem ? error.message : "Something went wrong. Try again.";
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  let answer: Response;
  try {
    answer = await fetch(`/api/splits${path}`, init);
  } catch {
    throw new Problem("Can’t reach PaiSay. Check your connection and try again.");
  }
  if (answer.ok) return answer;
  const body = await answer.json().catch(() => undefined);
  throw new Problem(body?.detail ?? "Something went wrong. Try again.", answer.status);
}

async function send(path: string, method = "GET", body?: unknown): Promise<View> {
  const json = body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  return (await call(path, { method, ...json })).json();
}

export async function startSplit(bill?: Blob): Promise<View> {
  const body = new FormData();
  if (bill) body.append("bill", bill);
  return (await call("", { method: "POST", body })).json();
}

export const getSplit = (id: string) => send(`/${id}`);
export const undoSplit = (id: string) => send(`/${id}/undo`, "POST");
export const saySplit = (id: string, text: string) => send(`/${id}/say`, "POST", { text });
export const saveSplit = (view: View, draft: Draft, stage: "check" | "split") =>
  send(`/${view.id}`, "PUT", { version: view.version, draft, stage });
export const getEarlier = async (): Promise<Earlier[]> => (await call("")).json();
export const getReply = async (id: string) => (await call(`/${id}/reply.mp3`)).arrayBuffer();

export function newId(prefix: string, taken: { id: string }[]): string {
  const used = new Set(taken.map((part) => part.id));
  let number = taken.length + 1;
  while (used.has(`${prefix}${number}`)) number++;
  return `${prefix}${number}`;
}
