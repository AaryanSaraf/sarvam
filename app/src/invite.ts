import { useEffect } from "react";
import { Linking, Share } from "react-native";

import { inWords, makeInvite } from "./server";
import { useToast } from "./ui/Toast";

/** Opens Android's share sheet with a link for a friend, or for everyone in a group. */
export function useInvite() {
  const toast = useToast();
  return async (who: { friend: string } | { group: string }) => {
    try {
      const { message } = await makeInvite(who);
      await Share.share({ message });
    } catch (error) {
      toast({ text: inWords(error) });
    }
  };
}

const tokenIn = (url?: string | null) => url?.match(/^paisay:\/\/invite\/([\w-]+)/)?.[1];

/** The button on an invite's web page opens the app with paisay://invite/ and its token. */
export function useInviteLinks(open: (token: string) => void) {
  useEffect(() => {
    const follow = (url?: string | null) => {
      const token = tokenIn(url);
      if (token) open(token);
    };
    Linking.getInitialURL().then(follow, () => undefined);
    const heard = Linking.addEventListener("url", ({ url }) => follow(url));
    return () => heard.remove();
  }, [open]);
}
