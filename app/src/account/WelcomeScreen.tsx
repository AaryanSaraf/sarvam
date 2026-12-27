import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { attempt, useLoaded } from "../ledger";
import { useNav, useScreen, useStatusBar } from "../nav";
import { changeMe, getHome } from "../server";
import { changeSettings, useSettings } from "../settings";
import { color } from "../tokens";
import { MainButton, QuietButton } from "../ui/buttons";
import { Coin } from "../ui/Coin";
import { Field } from "../ui/forms";
import { Words } from "../ui/Words";
import { UpiField } from "./UpiField";

/** The first time the app opens. Skipping leaves a ledger that's only on this phone.
 *
 * "Continue with Google" goes above the username, once the app has a Google Cloud login: see progress.md. */
export function WelcomeScreen() {
  const nav = useNav();
  const { isTop } = useScreen();
  const { bottom, top } = useSafeAreaInsets();
  const { welcomed } = useSettings();
  const { value: home, problem: offline } = useLoaded(getHome);
  const [name, setName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  useStatusBar("dark");

  const isKnown = !!home?.me.name;
  useEffect(() => {
    if (isKnown) changeSettings({ welcomed: true });
  }, [isKnown]);
  // An invite can be opened first, and that sets the account up too
  useEffect(() => {
    if (isTop && welcomed) nav.replace({ screen: "home" });
  }, [isTop, welcomed, nav]);

  async function save() {
    setChecked(true);
    if (!name.trim() || busy) return;
    setBusy(true);
    const wrong = await attempt(() => changeMe({ name: name.trim(), face: home?.me.face ?? null, upi_id: upiId.trim() || null }));
    setBusy(false);
    setProblem(wrong);
    if (!wrong) changeSettings({ welcomed: true });
  }

  if (isKnown || welcomed || !(home || offline)) return <View style={{ flex: 1 }} />;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: top + 40, paddingBottom: Math.max(bottom, 12) + 14 }}
    >
      <Coin size={52} />
      <Words size={30} line={37} weight={700} accessibilityRole="header" style={{ letterSpacing: -0.5, marginTop: 22 }}>
        What should friends call you?
      </Words>
      <Words tone={color.muted} style={{ marginTop: 6, marginBottom: 26 }}>
        They see it on the expenses you share.
      </Words>
      <View style={{ gap: 18 }}>
        <Field label="Username" value={name} onChange={setName} maxLength={30} autoCapitalize="words" problem={checked && !name.trim() ? "Enter a username, or skip this for now" : undefined} />
        <UpiField label="UPI ID (optional)" value={upiId} onChange={setUpiId} />
      </View>
      <Words size={15} line={21} tone={problem ? color.moneyOwed : color.muted} accessibilityRole={problem ? "alert" : undefined} style={{ marginTop: 8 }}>
        {problem || "For friends to pay you back."}
      </Words>
      <View style={{ flex: 1, minHeight: 32 }} />
      <MainButton onPress={save} disabled={busy}>
        Continue
      </MainButton>
      <View style={{ alignItems: "center", marginTop: 10 }}>
        <QuietButton onPress={() => changeSettings({ welcomed: true })}>Skip for now</QuietButton>
      </View>
    </ScrollView>
  );
}
