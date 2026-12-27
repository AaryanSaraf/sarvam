import type { Had } from "./units.ts";

export type FaceName = "crop" | "beard" | "long" | "curls" | "bun";
export type Cover = "red" | "blue" | "green";

/* The shapes in server/splits. Money is whole paise. */
export type Person = { id: string; name: string; face: FaceName | null; colour: number | null; friend: string | null };
export type Item = {
  id: string;
  name: string;
  quantity: number;
  amount: number;
  had: Had;
  pieces: Had;
  fixed: Record<string, number>;
};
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
export type Category = "food" | "groceries" | "travel" | "bike" | "stay" | "fuel" | "bills" | "shopping" | "fun" | "other";
export type Draft = {
  place: string;
  people: Person[];
  items: Item[];
  extras: Extra[];
  total: number | null;
  paid: number | null;
  paid_by: string | null;
  /** Told instead of scanned. It has one item. */
  no_bill: boolean;
  category: Category;
  day: string | null;
  group: string | null;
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
export type Topic = "unclear" | "same" | "start" | "amount" | "people" | "over" | "left" | "paid" | "payer" | "done" | "saved";
/** `by` is whose it is, when it's a friend's. Then only they can change it. */
export type Group = { id: string; name: string; cover: Cover; by: string | null };
export type View = {
  id: string;
  version: number;
  stage: "reading" | "check" | "split";
  problem: string | null;
  draft: Draft;
  sums: Sums;
  talk: { heard: string; reply: string; language: string; topic: Topic | null; changed: string[] };
  /** What we'd ask now, in English, and the ids of the dishes it's about. */
  next: { topic: Topic; text: string; about: string[] };
  can_undo: boolean;
  day: string;
  group: Group | null;
  /** "changed" when it's different from what was saved, which still counts. */
  saved: "no" | "changed" | "yes";
  /** The friend who added it, when it wasn't them. Then only that friend can change it. */
  by: string | null;
  /** Everyone else on it. Someone new becomes a friend when it's saved. */
  knows: Record<string, "new" | "friend" | "connected">;
};
/** The split as it would be if they stopped talking now. */
export type Preview = { draft: Draft; sums: Sums; changed: string[] };

/* The shapes in server/ledger. */
export type Friend = {
  id: string;
  name: string;
  /** What they call this friend, who may have chosen another username. */
  called: string;
  colour: number;
  face: FaceName | null;
  on_paisay: boolean;
  /** In their own list. The others only share an expense with them. */
  mine: boolean;
};
export type FriendRow = Friend & { balance: number; about: string };
export type GroupRow = Group & { people: number; balance: number };
export type Me = { name: string | null; face: FaceName | null; upi_id: string | null };
export type Home = {
  to_come: number;
  to_give: number;
  friends: FriendRow[];
  groups: GroupRow[];
  me: Me;
  unfinished: { split: string; what: string; amount: number } | null;
  /** The newest ones they're part of, in groups or not. */
  recent: ExpenseRow[];
};
export type ExpenseRow = {
  split: string;
  what: string;
  category: Category;
  day: string;
  /** Their name, or "You". */
  payer: string;
  amount: number;
  /** What it does to their balance: lent above zero, borrowed below. */
  mine: number;
  /** The group's name. */
  group: string | null;
};
export type AnswerLine = {
  kind: "expense" | "payment" | "other";
  what: string;
  amount: number;
  category: Category | null;
  day: string | null;
  split: string | null;
  batch: string | null;
};
export type Answer = {
  title: string;
  amount: number;
  way: "in" | "owed" | "even";
  note: string;
  lines: AnswerLine[];
  friend: Friend | null;
  group: Group | null;
};
export type Transfer = { by: string; to: string; amount: number };
export type GroupPage = GroupRow & {
  members: Friend[];
  expenses: ExpenseRow[];
  payments: { batch: string; day: string; by: string; to: string; amount: number }[];
  transfers: Transfer[];
};
export type GroupEdit = { name: string; cover: Cover | null; friends: string[]; new: string[] };
export type HomeReply = {
  kind: "split" | "answer" | "payback" | "group" | "remind" | "saved" | "undone" | "dropped" | "unclear";
  heard: string;
  reply: string;
  /** It ends in a question, so the microphone opens again. */
  asks: boolean;
  split: View | null;
  answer: Answer | null;
  /** Nobody in `by` or `to` is the person themself. */
  payback: { by: Friend | null; to: Friend | null; amount: number; left: number; group: Group | null } | null;
  group: { name: string; cover: Cover; people: { name: string; friend: Friend | null; colour: number }[] } | null;
  remind: { friend: string; group: string | null } | null;
  saved: { kind: "payment" | "group" | "split"; id: string } | null;
};

export type Invite = {
  by: string;
  face: FaceName | null;
  group: string | null;
  names: { id: string; name: string; colour: number; face: FaceName | null; taken: boolean }[];
  /** Friends they have already who may be the one who sent it. */
  could_be: { id: string; name: string; colour: number; face: FaceName | null }[];
};

/** Something went wrong, in words to show the person. */
export class Problem extends Error {
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

export function inWords(error: unknown): string {
  return error instanceof Problem ? error.message : "Something went wrong. Try again.";
}

/** Runs something and says what went wrong, or "". */
export async function attempt(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return "";
  } catch (error) {
    return inWords(error);
  }
}

const LONGEST_WAIT = 60_000;

let server = "";

/** Where the server is. Said once, before anything is asked of it. */
export function talkTo(address: string) {
  server = address;
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  let answer: Response;
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), LONGEST_WAIT);
  try {
    // The cookie that comes back is what makes this ledger theirs
    answer = await fetch(`${server}/api${path}`, { ...init, credentials: "include", signal: giveUp.signal });
  } catch {
    throw new Problem("Can’t reach PaiSay. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (answer.ok) return answer;
  const body = (await answer.json().catch(() => undefined)) as { detail?: unknown } | undefined;
  throw new Problem(typeof body?.detail === "string" ? body.detail : "Something went wrong. Try again.", answer.status);
}

async function send<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const json = body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const answer = await call(path, { method, ...json });
  return (answer.status === 204 ? undefined : await answer.json()) as T;
}

// --- Splits

/** With a photo or PDF, the server starts reading it. */
export async function startSplit(bill?: Blob, group?: string): Promise<View> {
  const body = new FormData();
  if (bill) body.append("bill", bill);
  const where = group ? `?group=${group}` : "";
  return (await call(`/splits${where}`, bill ? { method: "POST", body } : { method: "POST" })).json();
}
export const startSample = () => send<View>("/splits/sample", "POST");
export const getSplit = (id: string) => send<View>(`/splits/${id}`);
export const undoSplit = (id: string) => send<View>(`/splits/${id}/undo`, "POST");
export const saySplit = (id: string, text: string) => send<View>(`/splits/${id}/say`, "POST", { text });
export const previewSplit = (id: string, text: string) => send<Preview>(`/splits/${id}/preview`, "POST", { text });
export const changeSplit = (view: View, draft: Draft, stage: "check" | "split") =>
  send<View>(`/splits/${view.id}`, "PUT", { version: view.version, draft, stage });
export const keepSplit = (view: View) => send<View>(`/splits/${view.id}/save`, "POST", { version: view.version });
export const unkeepSplit = (id: string) => send<View>(`/splits/${id}/unsave`, "POST");
export const removeSplit = (id: string) => send<void>(`/splits/${id}`, "DELETE");
/** Friends that the new people on it could be, by their id on the split. */
export const getAlike = (id: string) => send<Record<string, Friend[]>>(`/splits/${id}/alike`);

// --- Home, friends and groups

export const getHome = () => send<Home>("/home");
export const sayHome = (text: string, group?: string) => send<HomeReply>("/home/say", "POST", { text, group });
export const confirmHome = () => send<HomeReply>("/home/confirm", "POST");
export const undoHome = () => send<HomeReply>("/home/undo", "POST");
export const dropHome = () => send<void>("/home/drop", "POST");
export const deleteMe = () => send<void>("/me", "DELETE");
export const changeMe = (me: Me) => send<Me>("/me", "PUT", me);
export const getFriend = (id: string) => send<Answer>(`/friends/${id}`);
export const changeFriend = (id: string, name: string, face: FaceName | null) => send<Friend>(`/friends/${id}`, "PUT", { name, face });
export const addFriend = (name: string, face: FaceName | null) => send<Friend>("/friends", "POST", { name, face });
export const disconnect = (friend: string) => send<void>(`/friends/${friend}/account`, "DELETE");
export const makeInvite = (who: { friend: string } | { group: string }) => send<{ url: string; message: string }>("/invites", "POST", who);
export const getInvite = (token: string) => send<Invite>(`/invites/${token}`);
/** `friend` is the name on the invite that's them. `maker` is who sent it, if they had them already. */
export const takeName = (token: string, friend: string, maker: string | null) => send<{ friend: string; group: string | null }>(`/invites/${token}`, "POST", { friend, maker });
export const getGroup = (id: string) => send<GroupPage>(`/groups/${id}`);
export const makeGroup = (edit: GroupEdit) => send<GroupPage>("/groups", "POST", edit);
export const changeGroup = (id: string, edit: GroupEdit) => send<GroupPage>(`/groups/${id}`, "PUT", edit);
export const removeGroup = (id: string) => send<void>(`/groups/${id}`, "DELETE");
/** "me" is the person themself. */
export const pay = (by: string, to: string, amount: number, group?: string) =>
  send<{ batch: string }>("/payments", "POST", { by, to, amount, group });
export const undoPay = (batch: string) => send<void>(`/payments/${batch}`, "DELETE");
export const makeLink = (friend: string, group?: string) => send<{ url: string; message: string }>("/links", "POST", { friend, group });

// --- Voice. `path` is "/home", or a split's.

export const getReply = async (path: string) => (await call(`${path}/reply.mp3`)).arrayBuffer();
export const listenAddress = (path: string) => `${server.replace(/^http/, "ws")}/api${path}/listen`;

export function newId(prefix: string, taken: { id: string }[]): string {
  const used = new Set(taken.map((part) => part.id));
  let number = taken.length + 1;
  while (used.has(`${prefix}${number}`)) number++;
  return `${prefix}${number}`;
}
