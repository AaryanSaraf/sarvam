const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

/** Money is whole paise everywhere. This is the only place it becomes rupees. */
export function rupees(paise: number): string {
  return (paise % 100 === 0 ? whole : exact).format(paise / 100);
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
