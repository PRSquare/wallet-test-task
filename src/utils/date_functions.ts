export function firstDayOfMonth(date: Date): Date {
  const d = new Date(0);
  d.setFullYear(date.getFullYear())
  d.setMonth(date.getMonth())
  return d;
}

/** returns a date n months before the given date */
export function monthsBefore(date: Date, n: number = 1): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() - n);
  return d;
}

export function monthsBetweenDates(dateA: Date, dateB: Date): number {
  const yearA = dateA.getFullYear();
  const monthA = dateA.getMonth();

  const yearB = dateB.getFullYear();
  const monthB = dateB.getMonth();

  return monthB - monthA + (yearB - yearA) * 12;
}
