export function firstDayOfMonth(date: Date): Date {
  const d = new Date(0);
  d.setFullYear(date.getFullYear());
  d.setMonth(date.getMonth());
  return d;
}
