import { Field } from "../ui/forms";

export function UpiField({ label = "UPI ID", value, onChange, problem }: { label?: string; value: string; onChange: (value: string) => void; problem?: string }) {
  return (
    <Field
      label={label}
      value={value}
      onChange={onChange}
      maxLength={100}
      keyboard="email-address"
      autoCapitalize="none"
      autoCorrect={false}
      placeholder="name@bank"
      problem={problem}
    />
  );
}
