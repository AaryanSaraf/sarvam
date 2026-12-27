import { View } from "react-native";

import type { Category } from "../server";
import { tint } from "../tokens";
import { Icon } from "./Icon";
import type { IconName } from "./icons";

const drawings: Record<Category, IconName> = {
  food: "utensils",
  groceries: "shopping-basket",
  travel: "car",
  bike: "bike",
  stay: "house",
  fuel: "fuel",
  bills: "receipt-text",
  shopping: "shopping-bag",
  fun: "ticket",
  other: "indian-rupee",
};

export const categoryNames: Record<Category, string> = {
  food: "Food",
  groceries: "Groceries",
  travel: "Travel",
  bike: "Bike",
  stay: "Stay",
  fuel: "Fuel",
  bills: "Bills",
  shopping: "Shopping",
  fun: "Going out",
  other: "Other",
};

/** What the money went on. */
export function Tile({ category, icon, size = 40 }: { category: Category; icon?: IconName; size?: number }) {
  const { behind, icon: tone } = tint[category];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: behind, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon ?? drawings[category]} size={Math.round(size * 0.53)} tone={tone} />
    </View>
  );
}
