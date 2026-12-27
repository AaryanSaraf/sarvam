import { talkTo } from "@shared/server";

/** Over USB, `adb reverse tcp:8000 tcp:8000` makes this reach the server on the Mac. See README.md. */
export const SERVER = process.env.EXPO_PUBLIC_SERVER ?? "http://localhost:8000";

talkTo(SERVER);

export * from "@shared/server";
