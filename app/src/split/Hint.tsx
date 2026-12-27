import { View } from "react-native";

import type { Friend } from "../server";
import { QuietButton } from "../ui/buttons";

/** Under somebody new whose name is close to a friend's. Nothing changes unless it's tapped. */
export function Hint({ friends, indent, onPick }: { friends?: Friend[]; indent: number; onPick: (friend: Friend) => void }) {
  if (!friends?.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 12, paddingLeft: indent }}>
      {friends.map((friend) => (
        <QuietButton key={friend.id} onPress={() => onPick(friend)}>
          {`Did you mean ${friend.name}?`}
        </QuietButton>
      ))}
    </View>
  );
}
