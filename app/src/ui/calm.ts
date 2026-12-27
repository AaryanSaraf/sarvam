import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

let known = false;

/** Whether they've asked their phone to move less. Then everything of ours holds still. */
export function useCalm(): boolean {
  const [calm, setCalm] = useState(known);
  useEffect(() => {
    const hear = (value: boolean) => {
      known = value;
      setCalm(value);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(hear, () => undefined);
    const watching = AccessibilityInfo.addEventListener("reduceMotionChanged", hear);
    return () => watching.remove();
  }, []);
  return calm;
}
