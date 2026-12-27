import { makeInvite } from "@shared/server";

import { useNotices } from "../ui/notices";

/** Sends a link for a friend, or for everyone in a group. */
export function useInvite() {
  const { share } = useNotices();
  return (who: { friend: string } | { group: string }) => share(async () => (await makeInvite(who)).message);
}
