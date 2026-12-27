import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { onDay } from "@shared/days";
import { rupees } from "@shared/money";

import type { Answer, AnswerLine } from "../server";
import { themed } from "../theme";
import { color } from "../tokens";
import { Row } from "../ui/buttons";
import { Face, type Someone } from "../ui/Face";
import { Tile } from "../ui/Tile";
import { Amount, fitted, Words } from "../ui/Words";

type Props = {
  answer: Answer;
  known: Someone[];
  onOpen: (split: string) => void;
  /** For taking a payment back. */
  onPayment?: (line: AnswerLine) => void;
  /** What to do about it. */
  children?: ReactNode;
};

/** A number, and what it's made of. */
export function AnswerView({ answer, known, onOpen, onPayment, children }: Props) {
  const { width } = useWindowDimensions();
  const text = rupees(answer.amount);
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {answer.friend && <Face person={answer.friend} size={60} />}
        <View style={{ flex: 1 }}>
          <Words size={19} line={24} weight={600} accessibilityRole="header">
            {answer.title}
          </Words>
          {answer.friend && answer.group && (
            <Words size={15} line={20} tone={color.muted}>
              {answer.group.name}
            </Words>
          )}
        </View>
      </View>
      <Amount wide size={fitted(text, width - 40, 78)} style={{ marginTop: 10, marginBottom: 14 }}>
        {text}
      </Amount>
      {children}
      {answer.note !== "" && (
        <Words tone={color.muted} style={{ marginBottom: 6 }}>
          {answer.note}
        </Words>
      )}
      {answer.lines.map((line, i) => (
        <Line key={i} line={line} known={known} onOpen={onOpen} onPayment={onPayment} />
      ))}
    </View>
  );
}

function Line({ line, known, onOpen, onPayment }: { line: AnswerLine; known: Someone[] } & Pick<Props, "onOpen" | "onPayment">) {
  const { kind, what, amount, split } = line;
  const friend = kind === "other" ? known.find(({ name }) => what === name || what.endsWith(` ${name}`)) : undefined;
  const inside = (
    <>
      {friend ? <Face person={friend} size={34} /> : <Tile category={line.category ?? "other"} icon={kind === "expense" ? undefined : "arrow-left-right"} size={34} />}
      <Words size={18} line={23} weight={600} numberOfLines={2} style={{ flex: 1 }}>
        {what}
      </Words>
      {line.day && (
        <Words size={15} tone={color.muted}>
          {onDay(line.day)}
        </Words>
      )}
      <Amount size={18} style={{ minWidth: 60, textAlign: "right" }}>
        {rupees(amount)}
      </Amount>
    </>
  );
  const open = split ? () => onOpen(split) : line.batch && onPayment ? () => onPayment(line) : undefined;
  return (
    <View style={styles.line}>
      {open ? (
        <Row onPress={open} style={styles.row}>
          {inside}
        </Row>
      ) : (
        <View style={styles.row}>{inside}</View>
      )}
    </View>
  );
}

const styles = themed(() => ({
  line: { borderBottomWidth: 1, borderColor: color.line },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingVertical: 6, borderRadius: 10 },
}));
