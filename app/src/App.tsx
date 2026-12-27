import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { KeyboardAvoidingView, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { InviteScreen } from "./account/InviteScreen";
import { SettingsScreen } from "./account/SettingsScreen";
import { WelcomeScreen } from "./account/WelcomeScreen";
import { GroupScreen } from "./group/GroupScreen";
import { SettleScreen } from "./group/SettleScreen";
import { FriendScreen } from "./home/FriendScreen";
import { HomeScreen } from "./home/HomeScreen";
import { type Route, Screens } from "./nav";
import { forgetPhotos } from "./scan/photo";
import { ScanScreen } from "./scan/ScanScreen";
import { settingsNow } from "./settings";
import { SplitScreen } from "./split/SplitScreen";
import { useTheme } from "./theme";
import { color } from "./tokens";
import { Toasts } from "./ui/Toast";

export function App() {
  useEffect(forgetPhotos, []);
  const theme = useTheme();
  return (
    <SafeAreaProvider>
      <StatusBar style={theme === "dark" ? "light" : "dark"} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.background }}>
        {/* The screens lie on top of each other, so they only make room for the keyboard inside something that does */}
        <View style={{ flex: 1 }}>
          <Toasts>
            <Screens first={{ screen: settingsNow().welcomed ? "home" : "welcome" }}>{shown}</Screens>
          </Toasts>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaProvider>
  );
}

function shown(route: Route) {
  switch (route.screen) {
    case "welcome":
      return <WelcomeScreen />;
    case "invite":
      return <InviteScreen token={route.token} />;
    case "home":
      return <HomeScreen />;
    case "settings":
      return <SettingsScreen />;
    case "scan":
      return <ScanScreen group={route.group} />;
    case "split":
      return <SplitScreen id={route.id} first={route.first} speak={route.speak} />;
    case "friend":
      return <FriendScreen id={route.id} />;
    case "group":
      return <GroupScreen id={route.id} />;
    case "settle":
      return <SettleScreen group={route.group} />;
  }
}
