/** Invented bands, for the tests. */
import type { Band, BandLink, Constellation, Musician, Part } from './api';

export const band = (id: string, values: Partial<Band> = {}): Band => ({
  id,
  name: id.replace(/^./, (letter) => letter.toUpperCase()),
  genres: [],
  side: false,
  ...values,
});

export const part = (role?: string, begin?: string): Part => ({
  solo: false,
  roles: role ? [role] : [],
  periods: begin ? [{ begin, end: null, ended: false }] : [],
});

export const link = (
  source: string,
  target: string,
  musicians: Musician[] = [{ name: 'Ada', source: part(), target: part() }],
): BandLink => ({ source, target, subgroup: false, musicians });

export const GRAPH: Constellation = {
  nodes: [
    band('phares', { genres: ['rock', 'pop'] }),
    band('néons', { genres: ['rock'] }),
    band('corail', { genres: ['jazz'] }),
    band('quai'),
  ],
  links: [
    link('phares', 'néons', [
      { name: 'Ada', source: part('guitar', '1990'), target: part('bass', '2001') },
      { name: 'Bruno', source: part('drums'), target: part() },
    ]),
    link('corail', 'phares', [
      { name: 'Ada', source: { ...part(), solo: true }, target: part('guitar', '1990') },
    ]),
  ],
  pending: 0,
};

export const WITH_SIDE: Constellation = {
  ...GRAPH,
  nodes: [...GRAPH.nodes, band('fanfare', { side: true }), band('orphéon', { side: true })],
  links: [...GRAPH.links, link('néons', 'fanfare'), link('corail', 'orphéon')],
};
