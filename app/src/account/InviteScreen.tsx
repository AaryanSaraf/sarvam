import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ledgerChanged } from "@shared/ledger";

import { useLoaded } from "../ledger";
import { useNav, useStatusBar } from "../nav";
import { attempt, changeMe, getHome, getInvite, takeName } from "../server";
import { changeSettings } from "../settings";
import { themed } from "../theme";
import { color } from "../tokens";
import { MainButton, Row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Field, Pill } from "../ui/forms";
import { Header } from "../ui/Header";
import { Icon } from "../ui/Icon";
import { Opening } from "../ui/Opening";
import { useToast } from "../ui/Toast";
import { Words } from "../ui/Words";

/** An invite someone sent. Saying which name is them is what connects the two. */
export function InviteScreen({ token }: { token: string }) {
  const nav = useNav();
  const toast = useToast();
  const { bottom } = useSafeAreaInsets();
  const { value: invite, problem: broken } = useLoaded(() => getInvite(token));
  const { value: home } = useLoaded(getHome);
  const [chosen, setChosen] = useState<string>();
  const [maker, setMaker] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  useStatusBar("dark");
  if (!invite || !home) return <Opening problem={broken} onBack={nav.back} />;

  const { by, face, group, names, could_be } = invite;
  const free = names.filter((one) => !one.taken);
  const me = chosen ?? (names.length === 1 ? free[0]?.id : undefined);
  const isNameless = !home.me.name;

  async function connect() {
    setChecked(true);
    if (!me || (isNameless && !name.trim()) || busy) return;
    setBusy(true);
    const wrong = await attempt(async () => {
      if (home && isNameless) await changeMe({ ...home.me, name: name.trim() });
      const { friend, group } = await takeName(token, me, maker);
      changeSettings({ welcomed: true });
      toast({ text: `You and ${by} are connected` });
      nav.replace(group ? { screen: "group", id: group } : { screen: "friend", id: friend });
    });
    setBusy(false);
    setProblem(wrong);
    ledgerChanged();
  }

  return (
    <View style={{ flex: 1 }}>
      <Header icon="x" label="Close" onBack={nav.back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <Face person={{ id: "by", name: by, face, colour: 2 }} size={64} />
        <Words size={27} line={34} weight={700} accessibilityRole="header" style={{ letterSpacing: -0.4, marginTop: 16 }}>
          {group ? `${by} added you to ${group}` : `${by} splits expenses with you`}
        </Words>
        <Words tone={color.muted} style={{ marginTop: 6 }}>
          {`You’ll both see every expense you share, the older ones too.`}
        </Words>

        {free.length === 0 ? (
          <Words style={{ marginTop: 24 }}>{`Every name on this invite is taken. Ask ${by} for a new one.`}</Words>
        ) : (
          <>
            <Words weight={600} style={styles.question}>
              {names.length > 1 ? "Which one is you?" : `${by} calls you`}
            </Words>
            <View accessibilityRole={names.length > 1 ? "radiogroup" : undefined}>
              {names.map((one) => (
                <View key={one.id} style={[styles.line, one.taken && { opacity: 0.55 }]}>
                  <Row label={`${one.name}${one.taken ? ", taken" : me === one.id ? ", chosen" : ""}`} onPress={() => !one.taken && setChosen(one.id)} style={styles.name}>
                    <Face person={one} size={44} />
                    <Words size={19} weight={600} numberOfLines={1} style={{ flex: 1 }}>
                      {one.name}
                    </Words>
                    {one.taken ? <Words tone={color.muted}>Taken</Words> : me === one.id && <Icon name="check" size={24} />}
                  </Row>
                </View>
              ))}
            </View>
            {checked && !me && (
              <Words tone={color.moneyOwed} accessibilityRole="alert" style={{ marginTop: 8 }}>
                Tap your name
              </Words>
            )}
            {could_be.length > 0 && (
              <>
                <Words weight={600} style={styles.question}>{`Is ${by} in your friends already?`}</Words>
                <View style={styles.pills}>
                  {could_be.map((one) => (
                    <Pill key={one.id} chosen={maker === one.id} onPress={() => setMaker(one.id)}>
                      {`Yes, ${one.name}`}
                    </Pill>
                  ))}
                  <Pill chosen={maker === null} onPress={() => setMaker(null)}>
                    No
                  </Pill>
                </View>
              </>
            )}
            {isNameless && (
              <Field
                style={{ marginTop: 24 }}
                label="Your username"
                value={name}
                onChange={setName}
                maxLength={30}
                autoCapitalize="words"
                problem={checked && !name.trim() ? `Enter a username, so ${by} knows it’s you` : undefined}
              />
            )}
          </>
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(bottom, 12) + 14 }}>
        {problem !== "" && (
          <Words tone={color.moneyOwed} accessibilityRole="alert" style={{ marginBottom: 12 }}>
            {problem}
          </Words>
        )}
        {free.length > 0 && (
          <MainButton onPress={connect} disabled={busy}>
            That’s me
          </MainButton>
        )}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  question: { marginTop: 28, marginBottom: 8 },
  line: { borderBottomWidth: 1, borderColor: color.line },
  name: { gap: 14, minHeight: 64, borderRadius: 12 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
