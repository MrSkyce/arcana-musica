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
  membranophone: 'batterie',
  eponymous: 'donne son nom au groupe',
  principal: 'premier pupitre',
  task: 'autre rôle',
  'choir vocals': 'chœur',
  'spoken vocals': 'voix parlée',
  'soprano vocals': 'soprano',
  'alto vocals': 'alto (voix)',
  'bass vocals': 'basse (voix)',
  'guitar family': 'guitares',
  'classical guitar': 'guitare classique',
  'slide guitar': 'guitare slide',
  'lap steel guitar': 'lap steel',
  'pedal steel guitar': 'pedal steel',
  'baritone guitar': 'guitare baryton',
  '12 string guitar': 'guitare à douze cordes',
  'acoustic bass guitar': 'basse acoustique',
  ukulele: 'ukulélé',
  mandolin: 'mandoline',
  mandola: 'mandole',
  bouzouki: 'bouzouki',
  'Irish bouzouki': 'bouzouki irlandais',
  cittern: 'cistre',
  tres: 'tres',
  lute: 'luth',
  oud: 'oud',
  lyre: 'lyre',
  kithara: 'cithare antique',
  harp: 'harpe',
  'Irish harp / clàrsach': 'harpe celtique',
  autoharp: 'autoharpe',
  sitar: 'sitar',
  'electric sitar': 'sitar électrique',
  topshuur: 'topshuur',
  'morin khuur': 'morin khuur (vièle mongole)',
  'temür khuur': 'guimbarde mongole',
  strings: 'cordes',
  viola: 'alto',
  fiddle: 'violon traditionnel',
  'electric cello': 'violoncelle électrique',
  nyckelharpa: 'nyckelharpa',
  'hurdy gurdy': 'vielle à roue',
  'hammered dulcimer': 'tympanon',
  bagpipe: 'cornemuse',
  'uilleann pipes': 'cornemuse irlandaise',
  'tin whistle': 'flûte irlandaise',
  'low whistle': 'flûte irlandaise grave',
  whistle: 'sifflet',
  recorder: 'flûte à bec',
  crumhorn: 'cromorne',
  shawm: 'chalemie',
  'soprano saxophone': 'saxophone soprano',
  'alto saxophone': 'saxophone alto',
  trombone: 'trombone',
  'bass trombone': 'trombone basse',
  cornet: 'cornet à pistons',
  flugelhorn: 'bugle',
  accordion: 'accordéon',
  melodica: 'mélodica',
  'Hammond organ': 'orgue Hammond',
  mellotron: 'mellotron',
  keytar: 'clavier-guitare',
  sampler: 'échantillonneur',
  'electronic instruments': 'instruments électroniques',
  'drum machine': 'boîte à rythmes',
  effects: 'effets',
  talkbox: 'talkbox',
  tambourine: 'tambourin',
  'tom-tom': 'tom',
  congas: 'congas',
  bongos: 'bongos',
  djembe: 'djembé',
  cajón: 'cajón',
  tabla: 'tabla',
  bodhrán: 'bodhrán',
  shakers: 'shakers',
  maracas: 'maracas',
  glockenspiel: 'glockenspiel',
  xylophone: 'xylophone',
  marimba: 'marimba',
  vibraphone: 'vibraphone',
  'tubular bells': 'cloches tubulaires',
};

export const rolesName = (roles: string[]) =>
  // Several instruments may have the same name in French.
  [...new Set(roles.map(roleName))].join(', ');

const roleName = (role: string) => (Object.hasOwn(ROLES, role) ? (ROLES[role] as string) : role);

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
  return [rolesName(roles), periods.map(periodName).filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(' · ');
}

export function duration(milliseconds: number | null): string {
  if (milliseconds === null) return '';
  const seconds = Math.round(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

/** For example "4 min 05". */
export function length(milliseconds: number): string {
  const seconds = Math.round(milliseconds / 1000);
  const rest = seconds % 60;
  if (seconds < 60) return `${String(rest)} s`;
  return `${String(Math.floor(seconds / 60))} min ${String(rest).padStart(2, '0')}`;
}
