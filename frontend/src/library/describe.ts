import { ALBUM_KINDS, countryName } from '../artists/labels';
import type { Result } from './api';

/** What tells namesakes apart. */
export function describe({ country, details, albumKind, released }: Result): string {
  const kind = ALBUM_KINDS.find(([value]) => value === albumKind)?.[2];
  return [country && countryName(country), details, kind, released?.slice(0, 4)]
    .filter(Boolean)
    .join(' · ');
}
