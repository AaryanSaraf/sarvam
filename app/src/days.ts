const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const INDIA = 5.5 * 60 * 60 * 1000;

/** Days come from the server as "2026-12-26", and are always days in India. */
export function onDay(day: string, now = new Date()): string {
  const [year, month, date] = day.split("-").map(Number);
  const text = `${date} ${MONTHS[(month ?? 1) - 1]}`;
  return String(year) === today(now).slice(0, 4) ? text : `${text} ${year}`;
}

export function today(now = new Date()): string {
  return new Date(now.getTime() + INDIA).toISOString().slice(0, 10);
}

/** The day so many days before another. */
export function before(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
