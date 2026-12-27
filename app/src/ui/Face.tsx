import { type ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { color, friends, skin } from "../tokens";
import { Words } from "./Words";

export type FaceName = "crop" | "beard" | "long" | "curls" | "bun";
export type Someone = { id: string; name: string; face?: FaceName | null; colour?: number | null };

type Props = {
  person: Someone;
  size?: number;
  /** A ring in the colour behind it, for faces that overlap. */
  ring?: string;
  style?: ViewStyle;
};

/** A person, as the portrait picked for them or their initial. Their name has to be nearby. */
export function Face({ person, size = 40, ring, style }: Props) {
  const own = friends[((person.colour ?? (person.id === "me" ? 1 : 2)) - 1) % friends.length] ?? friends[0];
  const edge = ring ? 2 : 0;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        { width: size + edge * 2, height: size + edge * 2, borderRadius: size, borderWidth: edge, borderColor: ring, overflow: "hidden" },
        { backgroundColor: own.light, alignItems: "center", justifyContent: "center" },
        style,
      ]}
    >
      {person.face ? (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          {portraits[person.face](own.deep)}
        </Svg>
      ) : (
        <Words size={size * 0.5} line={size * 0.72} weight={700} tone={own.deep} allowFontScaling={false}>
          {[...initialOf(person)][0]?.toUpperCase() ?? "?"}
        </Words>
      )}
    </View>
  );
}

const initialOf = ({ id, name }: Someone) => (id === "me" && name === "Me" ? "You" : name);

function Clothes({ colour }: { colour: string }) {
  return <Path d="M7 66c1-13 11-19 25-19s24 6 25 19z" fill={colour} />;
}

function Head({ tone }: { tone: keyof typeof skin }) {
  return (
    <>
      <Rect x={26.5} y={36} width={11} height={14} rx={5.5} fill={skin[tone].shade} />
      <Circle cx={20.4} cy={30.5} r={2.6} fill={skin[tone].tone} />
      <Circle cx={43.6} cy={30.5} r={2.6} fill={skin[tone].tone} />
      <Path d="M20.5 25c0-8 5-12.5 11.5-12.5S43.5 17 43.5 25v5c0 8-5.5 13-11.5 13s-11.5-5-11.5-13z" fill={skin[tone].tone} />
    </>
  );
}

function Eyes() {
  return (
    <G fill={color.hair}>
      <Circle cx={27.2} cy={29.5} r={1.45} />
      <Circle cx={36.8} cy={29.5} r={1.45} />
    </G>
  );
}

function Smile() {
  return <Path d="M28.3 35.3c1.9 2 5.5 2 7.4 0" fill="none" stroke={color.hair} strokeWidth={1.5} strokeLinecap="round" />;
}

/** Our own drawings. The clothes take the person's colour. */
const portraits: Record<FaceName, (clothes: string) => ReactNode> = {
  crop: (clothes) => (
    <>
      <Clothes colour={clothes} />
      <Head tone={3} />
      <Path d="M19 28c-2-11 4-18 13.5-18S47 16 45 28c-1-4-2.5-6.5-4-8-5 1.5-12 1-15-1.5-3 1.5-5.5 5-7 9.5z" fill={color.hair} />
      <Eyes />
      <Smile />
    </>
  ),
  beard: (clothes) => (
    <>
      <Clothes colour={clothes} />
      <Path d="M27 47l5 6 5-6" fill="none" stroke={color.sheet} strokeWidth={2.5} strokeLinejoin="round" />
      <Head tone={1} />
      <Path d="M20.5 29c0 9 4 15.5 11.5 15.5S43.5 38 43.5 29c-1.5 3-3 4-5 4.2-2-1.2-11-1.2-13 0-2-.2-3.5-1.2-5-4.2z" fill={color.hair} />
      <Path d="M19.2 28c-1.2-10 3.3-17.5 12.8-17.5S46 18 44.8 28c-.8-3-1.6-5-3-6.5-4 .5-15.6.5-19.6 0-1.4 1.5-2.2 3.5-3 6.5z" fill={color.hair} />
      <Path d="M28.8 37c1.5 1.2 4.9 1.2 6.4 0" fill="none" stroke={color.sheet} strokeWidth={1.7} strokeLinecap="round" />
      <Eyes />
    </>
  ),
  long: (clothes) => (
    <>
      <Path d="M32 9c-11 0-15.5 8-15.5 18 0 9-2 15-4 21h39c-2-6-4-12-4-21 0-10-4.5-18-15.5-18z" fill={color.hair} />
      <Clothes colour={clothes} />
      <Head tone={2} />
      <Path d="M32 12.5c-8 .5-12 6-12.3 16.5 5-2.5 10-8 12.3-14 2.3 6 7.3 11.5 12.3 14C44 18.5 40 13 32 12.5z" fill={color.hair} />
      <G fill={color.brand}>
        <Circle cx={20.3} cy={35} r={1.6} />
        <Circle cx={43.7} cy={35} r={1.6} />
      </G>
      <Eyes />
      <Smile />
    </>
  ),
  curls: (clothes) => (
    <>
      <Clothes colour={clothes} />
      <Head tone={4} />
      <G fill={color.hair}>
        <Circle cx={21.5} cy={21} r={5} />
        <Circle cx={25.5} cy={14.5} r={5.5} />
        <Circle cx={33} cy={12} r={6} />
        <Circle cx={40} cy={15.5} r={5.3} />
        <Circle cx={43} cy={22} r={4.5} />
        <Circle cx={32} cy={17} r={5} />
      </G>
      <G fill="none" stroke={color.hair} strokeWidth={1.5}>
        <Circle cx={27} cy={29.5} r={4} />
        <Circle cx={37} cy={29.5} r={4} />
        <Path d="M31 29.2h2" />
      </G>
      <Eyes />
      <Smile />
    </>
  ),
  bun: (clothes) => (
    <>
      <Circle cx={32} cy={9} r={6} fill={color.hair} />
      <Clothes colour={clothes} />
      <Head tone={1} />
      <Path d="M19.3 29c-1-11 4-17.5 12.7-17.5S45.7 18 44.7 29c-1.7-6-6-9.5-12.7-9.5S21 23 19.3 29z" fill={color.hair} />
      <Eyes />
      <Smile />
    </>
  ),
};

export const faceNames: Record<FaceName, string> = {
  crop: "Short hair",
  beard: "Beard",
  long: "Long hair",
  curls: "Curls and glasses",
  bun: "Hair in a bun",
};
