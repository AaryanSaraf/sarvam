import { Field } from "../ui/forms";

export function UpiField({ label = "UPI ID", ...field }: { label?: string; value: string; onChange: (value: string) => void; problem?: string }) {
  return <Field {...field} label={label} maxLength={100} inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="name@bank" />;
}
