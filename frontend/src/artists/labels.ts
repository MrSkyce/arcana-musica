import type { AlbumKind, Period } from './api';

/** With the name of a group of albums, then of a single one. */
export const ALBUM_KINDS: [AlbumKind, string, string][] = [
  ['album', 'Albums studio', 'Album studio'],
  ['ep', 'EP', 'EP'],
  ['single', 'Singles', 'Single'],
  ['live', 'Lives', 'Live'],
  ['compilation', 'Compilations', 'Compilation'],
  ['other', 'Autres', 'Autre'],
];

/** MusicBrainz only names roles in English. The others are shown as they are. */
const ROLES: Record<string, string> = {
  original: 'membre d’origine',
  founder: 'fondation du groupe',
  additional: 'renfort',
  vocals: 'voix',
  'lead vocals': 'chant',
  'background vocals': 'chœurs',
  'other vocals': 'autres voix',
  guitar: 'guitare',
  'electric guitar': 'guitare électrique',
  'acoustic guitar': 'guitare acoustique',
  'lead guitar': 'guitare solo',
  'rhythm guitar': 'guitare rythmique',
  bass: 'basse',
  'bass guitar': 'basse',
  'electric bass guitar': 'basse électrique',
  'double bass': 'contrebasse',
  'drums (drum set)': 'batterie',
  drums: 'batterie',
  percussion: 'percussions',
  keyboard: 'claviers',
  piano: 'piano',
  organ: 'orgue',
  synthesizer: 'synthétiseur',
  saxophone: 'saxophone',
  trumpet: 'trompette',
  violin: 'violon',
  cello: 'violoncelle',
  flute: 'flûte',
  harmonica: 'harmonica',
  turntable: 'platines',
};

export const roleName = (role: string) => ROLES[role] ?? role;

const regions = new Intl.DisplayNames('fr', {
  type: 'region',
  fallback: 'none',
});

/** Undefined for the special codes of MusicBrainz, such as "worldwide". */
export function countryName(code: string): string | undefined {
  try {
    return regions.of(code);
  } catch {
    return undefined;
  }
}

const year = (date: string | null) => date?.slice(0, 4);

export function periodName({ begin, end, ended }: Period): string {
  const [from, to] = [year(begin), year(end)];
  if (!ended && !to) return from ? `depuis ${from}` : '';
  if (from && to) return from === to ? from : `${from} – ${to}`;
  if (to) return `jusqu’en ${to}`;
  return from ? `à partir de ${from}, fin inconnue` : 'période inconnue';
}

/** What a musician does in a band, and when. Empty when nothing is known. */
export function partName({ roles, periods }: { roles: string[]; periods: Period[] }): string {
  return [roles.map(roleName).join(', '), periods.map(periodName).filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(' · ');
}

export function duration(milliseconds: number | null): string {
  if (milliseconds === null) return '';
  const seconds = Math.round(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}
