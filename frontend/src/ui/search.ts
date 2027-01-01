/** Without case nor accents. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Tells whether each of the words, even incomplete, is in one of the names. */
export function searchFor(words: string): (...names: string[]) => boolean {
  const searched = fold(words).split(/\s+/);
  return (...names) => {
    const text = fold(names.join(' '));
    return searched.every((word) => text.includes(word));
  };
}
