const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' });
const shortDay = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });
const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' });
const moment = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
const number = new Intl.NumberFormat('fr-FR');

const date = (timestamp: number) => new Date(timestamp * 1000);

export const formatDay = (timestamp: number) => day.format(date(timestamp));
export const formatShortDay = (timestamp: number) => shortDay.format(date(timestamp));
export const formatTime = (timestamp: number) => time.format(date(timestamp));
export const formatMoment = (timestamp: number) => moment.format(date(timestamp));
export const formatNumber = (value: number) => number.format(value);

/** A year, a month or a day, depending on what is known. */
export function formatPartialDate(value: string): string {
  if (value.length < 7) return value;
  const known = new Date(`${value.padEnd(10, '-01')}T12:00:00`);
  return (value.length < 10 ? month : shortDay).format(known);
}

/** In French, zero and one are singular. */
export function count(value: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(value)} ${value < 2 ? singular : plural}`;
}
