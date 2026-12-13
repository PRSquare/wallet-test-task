export class ComputableMonth {
  private date: Date;

  constructor(date: Date) {
	this.date = new Date(0);
	this.date.setFullYear(date.getFullYear());
	this.date.setMonth(date.getMonth());
  }

  addMonth(n: number = 1) {
	this.date.setMonth(this.date.getMonth() + n);
  }

  after(n: number = 1): ComputableMonth {
	const d = new Date(this.date);
	d.setMonth(d.getMonth() + n);
	return new ComputableMonth(d);
  }

  before(n: number = 1): ComputableMonth {
	const d = new Date(this.date);
	d.setMonth(d.getMonth() - n);
	return new ComputableMonth(d);
  }

  diff(date: ComputableMonth): number {
	const year = this.date.getFullYear();
	const month = this.date.getMonth();

	const otherYear = date.toDate().getFullYear();
	const otherMonth = date.toDate().getMonth();

	return month - otherMonth + (year - otherYear) * 12;
  }

  toISOString(): string {
	return this.date.toISOString();
  }

  toDate(): Date {
	return this.date;
  }
}

