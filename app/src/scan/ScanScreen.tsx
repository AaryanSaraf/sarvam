import { CameraView, useCameraPermissions } from "expo-camera";
import { getDocumentAsync } from "expo-document-picker";
import { useEffect, useRef, useState } from "react";
import { Image, Linking, StyleSheet, View } from "react-native";

import { useNav, useScreen, useStatusBar } from "../nav";
import { inWords, Problem, startSplit } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { Press, QuietButton, RoundButton } from "../ui/buttons";
import { Words } from "../ui/Words";
import { photos, prepare } from "./photo";
import { Corners, Viewfinder } from "./Viewfinder";

/** Point it at a bill. */
export function ScanScreen({ group }: { group?: string }) {
  const nav = useNav();
  const { isTop } = useScreen();
  const camera = useRef<CameraView>(null);
  const [permission, askPermission] = useCameraPermissions();
  const [hasAsked, setHasAsked] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [taken, setTaken] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  useStatusBar("light");

  const canAsk = !!permission && !permission.granted && permission.canAskAgain;
  const allow = () => askPermission().finally(() => setHasAsked(true));
  useEffect(() => {
    if (canAsk) allow();
  }, [canAsk]);

  /** Android also calls it blocked when its question was only closed, so ask before sending them to settings. */
  async function allowAgain() {
    const asked = Date.now();
    const { granted, canAskAgain } = await askPermission();
    const sawTheQuestion = Date.now() - asked > 500;
    if (!granted && !canAskAgain && !sawTheQuestion) Linking.openSettings();
  }

  async function start(getFile: () => Promise<{ uri: string; isPdf: boolean } | undefined>) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const file = await getFile();
      if (file) {
        if (!file.isPdf) setTaken(file.uri);
        const view = await startSplit(await prepare(file.uri, file.isPdf), group);
        if (!file.isPdf) photos.set(view.id, file.uri);
        nav.replace({ screen: "split", id: view.id, first: view });
        return;
      }
    } catch (error) {
      setProblem(inWords(error));
      setTaken("");
    }
    setBusy(false);
  }

  const shoot = () =>
    start(async () => {
      const picture = await camera.current?.takePictureAsync({ quality: 0.92, shutterSound: false }).catch(() => undefined);
      if (!picture) throw new Problem("The camera didn’t give a picture. Try again, or choose a photo.");
      return { uri: picture.uri, isPdf: false };
    });
  const choose = () =>
    start(async () => {
      const { assets } = await getDocumentAsync({ type: ["image/*", "application/pdf"], copyToCacheDirectory: true });
      const [file] = assets ?? [];
      return file && { uri: file.uri, isPdf: file.mimeType === "application/pdf" || file.name.toLowerCase().endsWith(".pdf") };
    });

  const isBlocked = !!permission && !permission.granted && (hasAsked || !canAsk);
  const hint = isBlocked ? "Choose a photo of the bill, or say it" : "Fit the whole bill in, down to the total";
  return (
    <Viewfinder
      header={
        <>
          <RoundButton label="Close" icon="x" look="voice" onPress={() => nav.back()} />
          <Words size={19} weight={600} tone={color.onVoice} accessibilityRole="header" style={{ flex: 1, textAlign: "center", paddingRight: 56 }}>
            Scan the bill
          </Words>
        </>
      }
      panel={
        <>
          <Words
            tone={color.onVoice}
            accessibilityRole={problem ? "alert" : undefined}
            accessibilityLiveRegion="polite"
            style={{ textAlign: "center", marginBottom: 16 }}
          >
            {problem || (busy ? "Sending the bill…" : hint)}
          </Words>
          <View style={styles.buttons}>
            <RoundButton label="Choose a photo or PDF" icon="image" look="voice" size="large" disabled={busy} onPress={choose} />
            <Press label="Take the photo" onPress={shoot} disabled={busy || !isReady} style={styles.shutter}>
              <View style={styles.inside} />
            </Press>
            <RoundButton label="No bill, just say it" icon="mic" look="voice" size="large" disabled={busy} onPress={() => nav.back(true)} />
          </View>
        </>
      }
    >
      {permission?.granted && isTop && !taken && (
        <CameraView ref={camera} facing="back" animateShutter={false} style={StyleSheet.absoluteFill} onCameraReady={() => setIsReady(true)} />
      )}
      {taken !== "" && <Image source={{ uri: taken }} resizeMode="cover" style={StyleSheet.absoluteFill} />}
      <Corners />
      {isBlocked && (
        <View style={styles.blocked}>
          <Words size={19} line={26} weight={600} tone={color.onVoice} style={{ textAlign: "center" }}>
            PaiSay needs the camera to scan a bill.
          </Words>
          <QuietButton look="sheet" onPress={allowAgain}>
            Allow the camera
          </QuietButton>
        </View>
      )}
    </Viewfinder>
  );
}

const styles = themed(() => ({
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  shutter: { width: 80, height: 80, padding: 4, borderRadius: 40, borderWidth: 5, borderColor: color.onVoice },
  inside: { flex: 1, borderRadius: 40, backgroundColor: color.brand },
  blocked: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 60 },
}));
