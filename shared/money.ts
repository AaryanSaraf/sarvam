/** Money is whole paise everywhere. This is the only place where the app and the website turn it into rupees. */
export function rupees(paise: number): string {
  const whole = String(Math.floor(Math.abs(paise) / 100));
  const part = Math.abs(paise) % 100;
  // Lakhs and crores: the last three digits, and then twos
  const head = whole.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ",");
  const text = head ? `${head},${whole.slice(-3)}` : whole;
  return `${paise < 0 ? "-" : ""}₹${text}${part ? `.${String(part).padStart(2, "0")}` : ""}`;
}

/** What goes in an amount field: 1169.50 */
export function forField(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/** "₹1,169.50" typed by a person, as 116950. Undefined when it isn't an amount. */
export function toPaise(typed: string): number | undefined {
  const digits = typed.replace(/[₹,\s]/g, "");
  if (!/^\d{1,8}(\.\d{0,2})?$|^\.\d{1,2}$/.test(digits)) return undefined;
  return Math.round(Number(digits) * 100);
}
