import type { Kind, Medium, Status } from './api';

export const KINDS: [Kind, string][] = [
  ['artist', 'Groupes'],
  ['album', 'Albums'],
  ['track', 'Morceaux'],
];

export const KIND_NAMES: Record<Kind, string> = {
  artist: 'Groupe',
  album: 'Album',
  track: 'Morceau',
};

export const STATUSES: [Status, string][] = [
  ['to_discover', 'À découvrir'],
  ['listened', 'Écouté'],
  ['loved', 'Adoré'],
];

export const statusName = (status: Status) => STATUSES.find(([value]) => value === status)?.[1];

export const MEDIA: [Medium, string][] = [
  ['cd', 'CD'],
  ['vinyl', 'Vinyle'],
  ['file', 'Fichier'],
];

const mark = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const formatMark = (rating: number) => mark.format(rating);
