/** Invented entries, with the shape of a real French export (non-breaking spaces included). */

const START = Date.parse('2026-03-01T20:00:00.000Z');

export function entry(minutes: number, title: string, artist: string | null, more: object = {}) {
  return {
    header: 'YouTube\u00a0Music',
    title: `Vous avez regardé\u00a0${title}`,
    titleUrl: `https://music.youtube.com/watch?v=id-${title.replace(/\W/g, '')}`,
    ...(artist && { subtitles: [{ name: artist, url: 'https://www.youtube.com/channel/x' }] }),
    time: new Date(START + minutes * 60_000).toISOString(),
    products: ['YouTube'],
    ...more,
  };
}

export function video(minutes: number, title: string) {
  return entry(minutes, title, 'Une chaîne', {
    header: 'YouTube',
    titleUrl: 'https://www.youtube.com/watch?v=video',
  });
}

export const at = (minutes: number) => START / 1000 + minutes * 60;
