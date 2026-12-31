import { expect, test } from 'vitest';

import { at, entry, video } from './fixtures';
import { parseTakeout } from './parse';

const parse = (entries: unknown) => parseTakeout(JSON.stringify(entries));
const titles = (entries: object[]) => parse(entries).listens.map((listen) => listen.title);

test('keeps YouTube Music tracks, oldest first', () => {
  const history = parse([
    entry(10, 'Marée basse', 'Les Phares Imaginaires - Topic'),
    video(5, 'Une vidéo privée'),
    entry(0, 'Grand large', 'Les Phares Imaginaires - Topic'),
  ]);

  expect(history).toEqual({
    listens: [
      {
        listenedAt: at(0),
        artist: 'Les Phares Imaginaires',
        title: 'Grand large',
        videoId: 'id-Grandlarge',
      },
      {
        listenedAt: at(10),
        artist: 'Les Phares Imaginaires',
        title: 'Marée basse',
        videoId: 'id-Marebasse',
      },
    ],
    skipped: [],
    incomplete: 0,
  });
});

test('sets apart tracks left within 30 seconds, for a track or a video', () => {
  const history = parse([
    entry(0, 'Passé', 'A - Topic'),
    entry(0.2, 'Écouté', 'A - Topic'),
    entry(5, 'Quitté pour une vidéo', 'A - Topic'),
    video(5.4, 'Vidéo'),
    entry(9, 'Dernier', 'A - Topic'),
  ]);

  expect(history.listens.map((listen) => listen.title)).toEqual(['Écouté', 'Dernier']);
  expect(history.skipped.map((listen) => listen.title)).toEqual(['Passé', 'Quitté pour une vidéo']);
});

test('counts entries without artist, title or date', () => {
  const history = parse([
    entry(0, 'Complet', 'A - Topic'),
    entry(5, 'https://music.youtube.com/watch?v=gone', null),
    entry(10, 'https://music.youtube.com/watch?v=gone', 'A - Topic'),
    entry(15, 'Artiste inconnu', 'Release - Topic'),
    entry(20, 'Sans date', 'A - Topic', { time: undefined }),
  ]);

  expect(history.listens).toHaveLength(1);
  expect(history.incomplete).toBe(4);
});

test('reads the artist from the title of a video clip', () => {
  const [clip, channel] = parse([
    entry(0, 'Les Phares - Marée basse (Official Music Video)', 'LesPharesVEVO'),
    entry(5, 'Marée haute', 'Les Phares'),
  ]).listens;

  expect(clip).toMatchObject({ artist: 'Les Phares', title: 'Marée basse' });
  expect(channel).toMatchObject({ artist: 'Les Phares', title: 'Marée haute' });
});

test('keeps a dash in the title of a regular track', () => {
  expect(titles([entry(0, 'Marée - Live', 'A - Topic')])).toEqual(['Marée - Live']);
});

test('removes the English wording', () => {
  expect(titles([entry(0, '', 'A - Topic', { title: 'Watched Low Tide' })])).toEqual(['Low Tide']);
});

test('guesses the wording of other languages, before or after the title', () => {
  const words = [...'abcdefghijklmnopqrstuvwxy'].map((letter) => `${letter}x${letter}`);
  const before = words.map((w, i) => entry(i, '', 'A - Topic', { title: `Has visto ${w}` }));
  const after = words.map((w, i) => entry(i, '', 'A - Topic', { title: `${w} angesehen` }));

  expect(titles(before)).toEqual(words);
  expect(titles(after)).toEqual(words);
});

test.each([
  ['html', '<html><body>Historique</body></html>'],
  ['unreadable', '[{"header": "YouTube Mu'],
  ['not-a-history', '{"playlists": []}'],
  ['not-a-history', '[]'],
  ['not-a-history', '[{"name": "autre"}, null, 3]'],
  ['no-music', JSON.stringify([video(0, 'Vidéo')])],
])('refuses a file: %s', (kind, text) => {
  expect(() => parseTakeout(text)).toThrow(expect.objectContaining({ kind }) as Error);
});
