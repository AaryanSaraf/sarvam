import { useState } from "react";
import { TextInput, View } from "react-native";

import { useBack } from "../nav";
import { themed } from "../theme";
import { color, shadow } from "../tokens";
import { RoundButton } from "../ui/buttons";

/** Typing goes the same way as talking. */
export function TypeIt({ start, example, onSend, onClose }: { start: string; example: string; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(start);
  useBack(onClose);

  function send() {
    if (text.trim()) onSend(text.trim());
  }
  return (
    <View style={styles.row}>
      <RoundButton label="Stop typing" icon="x" size="medium" onPress={onClose} />
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={send}
        submitBehavior="submit"
        returnKeyType="send"
        multiline
        autoFocus
        maxLength={4000}
        accessibilityLabel="What happened"
        placeholder={example}
        placeholderTextColor={color.muted}
        cursorColor={color.text}
        selectionColor={color.brand}
        style={styles.box}
      />
      <RoundButton label="Send" icon="send-horizontal" size="medium" look="brand" disabled={!text.trim()} onPress={send} />
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 10, marginTop: 16 },
  box: {
    flex: 1,
    minHeight: 52,
    maxHeight: 128,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 26,
    backgroundColor: color.sheet,
    boxShadow: shadow.button,
    color: color.text,
    fontFamily: "Anek Latin",
    fontSize: 18,
    lineHeight: 26,
  },
}));
