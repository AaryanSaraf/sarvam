import { StatusBar as Bar } from "expo-status-bar";
import { Pressable, ScrollView, StatusBar, StyleSheet, View } from "react-native";

import { color } from "./tokens";
import { useListening } from "./useListening";
import { Amount, Words } from "./Words";

// Goes when the real screens arrive. It answers two questions: does live voice work, and do all the scripts draw right?
const SAID = [
  "Paneer सबने share किया, biryani Rahul की थी",
  "நானும் Rahul-உம் ஒரு கோக் ஷேர் பண்ணோம்",
  "బిర్యానీ రాహుల్‌ది",
  "বিরিয়ানি রাহুলের ছিল",
  "बिर्याणी राहुलची होती",
  "બિરયાની રાહુલની હતી",
  "ਬਿਰਿਆਨੀ ਰਾਹੁਲ ਦੀ ਸੀ",
  "ಬಿರಿಯಾನಿ ರಾಹುಲ್‌ದು",
  "ബിരിയാണി രാഹുലിന്റേതായിരുന്നു",
  "ବିରିୟାନି ରାହୁଲଙ୍କର ଥିଲା",
];
const LABEL = { idle: "Tap to talk", starting: "Starting", listening: "Tap when you’re done", finishing: "Last words" };

export function TestScreen() {
  const { state, words, level, problem, facts, start, finish } = useListening();
  const talking = state === "listening";
  return (
    <View style={styles.page}>
      <Bar style="dark" />
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.amounts}>
          <Amount size={40}>₹1,240.50</Amount>
          <Amount>₹630</Amount>
        </View>
        {SAID.map((line) => (
          <View key={line} style={styles.line}>
            <Words size={19}>{line}</Words>
            <Words weight={700}>{line}</Words>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.panel, talking && { backgroundColor: color.brand }]}>
        <View style={[styles.level, { width: `${Math.min(100, level * 400)}%` }]} />
        <Words size={22} weight={600} style={{ minHeight: 64 }}>
          {words || (talking ? "Listening" : "Say who had what")}
        </Words>
        {problem !== "" && <Words style={{ color: color.moneyOwed }}>{problem}</Words>}
        <Words size={14} style={{ color: talking ? color.text : color.muted }}>
          {`Microphone ${facts.rate ?? "–"} Hz. First words ${facts.firstWords ?? "–"} ms. Last words ${facts.lastWords ?? "–"} ms.`}
        </Words>
        <Pressable
          accessibilityRole="button"
          disabled={state === "starting" || state === "finishing"}
          onPress={talking ? finish : start}
          style={[styles.button, { backgroundColor: talking ? color.sheet : color.brand }]}
        >
          <Words weight={700}>{LABEL[state]}</Words>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.background, paddingTop: StatusBar.currentHeight },
  list: { padding: 20, gap: 12 },
  amounts: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  line: { backgroundColor: color.sheet, borderRadius: 16, padding: 14 },
  panel: { backgroundColor: color.raised, padding: 20, paddingBottom: 56, gap: 10 },
  level: { height: 4, borderRadius: 2, backgroundColor: color.voice },
  button: { minHeight: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
});
