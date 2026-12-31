import type { ApiClient } from '../api/client';
import type { Period } from '../artists/api';

export interface Band {
  id: string;
  name: string;
  genres: string[];
  /** A side project: outside the library, but linked to it. */
  side: boolean;
}

export interface Part {
  /** The band is the musician: a solo career. */
  solo: boolean;
  roles: string[];
  periods: Period[];
}

export interface Musician {
  name: string;
  source: Part;
  target: Part;
}

export interface BandLink {
  source: string;
  target: string;
  /** One of the bands comes from the other. */
  subgroup: boolean;
  musicians: Musician[];
}

export interface Constellation {
  nodes: Band[];
  links: BandLink[];
  /** How many bands have not been read yet. */
  pending: number;
}

export async function fetchConstellation(api: ApiClient, side: boolean): Promise<Constellation> {
  return (await api.get(`/api/constellation${side ? '?side=1' : ''}`)) as Constellation;
}
