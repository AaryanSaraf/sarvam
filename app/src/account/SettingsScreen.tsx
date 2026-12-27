import { type ReactNode, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ledgerChanged } from "@shared/ledger";

import { useLoaded } from "../ledger";
import { useNav, useStatusBar } from "../nav";
import { forgetPhotos } from "../scan/photo";
import { attempt, deleteMe, getHome } from "../server";
import { changeSettings, useSettings } from "../settings";
import { themed } from "../theme";
import { color } from "../tokens";
import { Row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Choice, DeleteButton } from "../ui/forms";
import { Header } from "../ui/Header";
import { Icon } from "../ui/Icon";
import { Opening } from "../ui/Opening";
import { useToast } from "../ui/Toast";
import { Words } from "../ui/Words";
import { YouSheet } from "./YouSheet";

export function SettingsScreen() {
  const nav = useNav();
  const toast = useToast();
  const { bottom } = useSafeAreaInsets();
  const { muted, theme } = useSettings();
  const { value: home, problem } = useLoaded(getHome);
  const [editing, setEditing] = useState(false);
  useStatusBar("dark");
  if (!home) return <Opening problem={problem} onBack={nav.back} />;

  const { me } = home;
  const connected = home.friends.filter((friend) => friend.on_paisay && friend.mine);

  async function forgetEverything() {
    const wrong = await attempt(deleteMe);
    if (wrong) return toast({ text: wrong });
    forgetPhotos();
    changeSettings({ welcomed: false });
    nav.restart({ screen: "welcome" });
    ledgerChanged();
  }
  const askToForget = () =>
    Alert.alert("Delete everything?", "Your bills, friends, groups and what everyone owes are deleted from PaiSay. Connected friends keep what they added themselves. This can’t be undone.", [
      { text: "Keep it", style: "cancel" },
      { text: "Delete everything", style: "destructive", onPress: forgetEverything },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Settings" onBack={nav.back} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(bottom, 12) + 28 }}>
        <Row label={`${me.name ?? "Add a username"}, ${me.upi_id ?? "no UPI ID yet"}. Change it`} onPress={() => setEditing(true)} style={styles.you}>
          <Face person={{ id: "me", name: me.name ?? "You", face: me.face }} size={56} />
          <View style={{ flex: 1 }}>
            <Words size={21} line={27} weight={700} numberOfLines={1}>
              {me.name ?? "Add a username"}
            </Words>
            <Words tone={color.muted} numberOfLines={1}>
              {me.upi_id ?? "No UPI ID yet"}
            </Words>
          </View>
          <Icon name="pencil" size={20} tone={color.muted} />
        </Row>

        <View style={{ gap: 24, marginTop: 20 }}>
          <Choice
            label="Theme"
            options={{ phone: "Same as phone", light: "Light", dark: "Dark" }}
            value={theme}
            onChange={(chosen) => changeSettings({ theme: chosen })}
          />
          <Choice
            label="PaiSay’s replies"
            options={{ aloud: "Read aloud", shown: "Only show them" }}
            value={muted ? "shown" : "aloud"}
            onChange={(how) => changeSettings({ muted: how === "shown" })}
          />
        </View>

        <Section title="Connected friends">
          {connected.map((friend) => (
            <Row key={friend.id} onPress={() => nav.push({ screen: "friend", id: friend.id })} style={styles.friend}>
              <Face person={friend} size={40} />
              <Words size={18} weight={600} numberOfLines={1} style={{ flex: 1 }}>
                {friend.name}
              </Words>
            </Row>
          ))}
          {!connected.length && <Words tone={color.muted}>Nobody yet. Open a friend from Home to invite them.</Words>}
        </Section>

        <Section title="What PaiSay keeps">
          <Words tone={color.muted}>
            What you say, type or photograph goes to Sarvam AI to be understood. PaiSay doesn’t keep recordings or photos. It keeps your bills, your friends’ names, your UPI ID and the words you last said on Home and on each bill.
          </Words>
          <Words tone={color.muted} style={{ marginTop: 10 }}>
            Connected friends see your username, your picture and the expenses you’re both on.
          </Words>
        </Section>

        <Section title="This account">
          <Words tone={color.muted} style={{ marginBottom: 10 }}>
            It’s only on this phone for now. If you uninstall PaiSay or clear its data, you can’t get back into it.
          </Words>
          <DeleteButton onPress={askToForget}>Delete everything</DeleteButton>
        </Section>
      </ScrollView>
      {editing && <YouSheet me={me} onClose={() => setEditing(false)} />}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 32 }}>
      <Words size={18} line={24} weight={600} accessibilityRole="header" style={{ marginBottom: 8 }}>
        {title}
      </Words>
      {children}
    </View>
  );
}

const styles = themed(() => ({
  you: { gap: 14, minHeight: 76, borderRadius: 16, marginHorizontal: -8, paddingHorizontal: 8 },
  friend: { gap: 14, minHeight: 60, borderBottomWidth: 1, borderColor: color.line },
}));
