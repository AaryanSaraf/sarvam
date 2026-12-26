/** Over USB, `adb reverse tcp:8000 tcp:8000` makes this reach the server on the Mac. See README.md. */
export const SERVER = process.env.EXPO_PUBLIC_SERVER ?? "http://localhost:8000";

/** Starts an empty bill, so there's something to talk about. Reads no photo, so it costs nothing. */
export async function startSplit(): Promise<string> {
  const reply = await fetch(`${SERVER}/api/splits`, { method: "POST", credentials: "include" });
  if (!reply.ok) throw new Error(`The server answered ${reply.status}.`);
  return ((await reply.json()) as { id: string }).id;
}

export function listenAddress(splitId: string): string {
  return `${SERVER.replace(/^http/, "ws")}/api/splits/${splitId}/listen`;
}
