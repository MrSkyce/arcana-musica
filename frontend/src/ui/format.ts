const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' });
const shortDay = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' });
const moment = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
const number = new Intl.NumberFormat('fr-FR');

const date = (timestamp: number) => new Date(timestamp * 1000);

export const formatDay = (timestamp: number) => day.format(date(timestamp));
export const formatShortDay = (timestamp: number) => shortDay.format(date(timestamp));
export const formatTime = (timestamp: number) => time.format(date(timestamp));
export const formatMoment = (timestamp: number) => moment.format(date(timestamp));
export const formatNumber = (value: number) => number.format(value);

/** In French, zero and one are singular. */
export function count(value: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(value)} ${value < 2 ? singular : plural}`;
}
