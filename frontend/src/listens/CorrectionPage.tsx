import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import type { ApiClient } from '../api/client';
import { fetchItem, type Item, pagePath, search } from '../library/api';
import { describe } from '../library/describe';
import { BackLink } from '../ui/BackLink';
import { LoadError } from '../ui/LoadError';
import { useKept } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import { type Corrected, fetchSuggestions, saveCorrection } from './api';
import { ArtistLinks } from './ArtistLinks';
import { type Candidate, Candidates } from './Candidates';

type Kind = Corrected['kind'];

const KINDS: [Kind, string][] = [
  ['track', 'Ce morceau'],
  ['artist', 'Le groupe'],
  ['album', 'L’album'],
];

/** Corrects a listen: its track, its band or its album. Or an album alone, from its page. */
export function CorrectionPage() {
  const [query] = useSearchParams();
  const artist = query.get('artiste') ?? '';
  const title = query.get('titre') ?? '';
  const album = query.get('album');
  return (
    <Correction
      key={`${artist}|${title}|${album ?? ''}`}
      artist={artist}
      title={title}
      albumId={album}
    />
  );
}

interface Names {
  artist: string;
  /** Empty when only an album is corrected. */
  title: string;
}

function Correction({ artist, title, albumId }: Names & { albumId: string | null }) {
  const kinds = KINDS.filter(([kind]) => (kind === 'album' ? albumId : title));
  const [kind, setKind] = useKept<Kind>('kind', title ? 'track' : 'album');
  const [done, setDone] = useKept<{ kind: Kind; name: string; chosen: Candidate } | undefined>(
    'done',
    undefined,
  );

  /** `name` is the one that is replaced. */
  const choose = (corrected: Corrected, name: string) => async (api: ApiClient, by: Candidate) => {
    await saveCorrection(api, corrected, by.id);
    setDone({ kind: corrected.kind, name, chosen: by });
  };

  return (
    <section>
      <BackLink section="/ecoutes" />
      {done ? (
        <Done {...done} />
      ) : (
        <>
          <h1>{title ? 'Corriger une écoute' : 'Remplacer un album'}</h1>
          {title && (
            <>
              <p>
                <strong>{title}</strong>
                <br />
                {artist}
              </p>
              <fieldset>
                <legend>Que voulez-vous corriger ?</legend>
                {kinds.map(([value, label]) => (
                  <label key={value} className="choice">
                    <input
                      type="radio"
                      name="kind"
                      checked={kind === value}
                      onChange={() => {
                        setKind(value);
                      }}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {kind === 'track' && (
            <TrackChoice
              artist={artist}
              title={title}
              choose={choose({ kind, artist, title }, title)}
            />
          )}
          {kind === 'artist' && (
            <ArtistChoice artist={artist} choose={choose({ kind, artist }, artist)} />
          )}
          {kind === 'album' && albumId && (
            <AlbumChoice
              id={albumId}
              choose={(album) => choose({ kind, albumId: album.id }, album.name)}
            />
          )}
        </>
      )}
    </section>
  );
}

function Done({ kind, name, chosen }: { kind: Kind; name: string; chosen: Candidate }) {
  return (
    <>
      <h1>Correction enregistrée</h1>
      <p role="status">
        {kind === 'track' && (
          <>
            Toutes les écoutes de « {name} » sont rattachées à « {chosen.name} », de{' '}
            <ArtistLinks artists={chosen.artists} />.
          </>
        )}
        {kind === 'artist' && (
          <>
            Toutes les écoutes de « {name} » sont rattachées à{' '}
            <ArtistLinks artists={[{ id: chosen.id, name: chosen.name }]} />. Leurs morceaux sont
            recherchés en arrière-plan : ils apparaîtront peu à peu.
          </>
        )}
        {kind === 'album' && (
          <>
            « {name} » est remplacé par{' '}
            <Link className="touch" to={pagePath('album', chosen.id)}>
              {chosen.name}
            </Link>{' '}
            pour toutes ses écoutes.
          </>
        )}
      </p>
      <p>
        <Link className="touch" to="/ecoutes/corrections">
          Voir ou annuler les corrections
        </Link>
      </p>
    </>
  );
}

type Choose = (api: ApiClient, candidate: Candidate) => Promise<void>;

function TrackChoice({ artist, title, choose }: Names & { choose: Choose }) {
  const [searched, setSearched] = useKept('searched', { artist, title });
  return (
    <Candidates
      kind="track"
      heading="Morceaux trouvés"
      nothing="Aucun morceau trouvé. Essayez une autre orthographe."
      find={async (api) =>
        (await fetchSuggestions(api, searched.artist, searched.title)).map((found) => ({
          id: found.id,
          name: found.title,
          artists: found.artists,
          details: found.album ?? '',
        }))
      }
      choose={choose}
    >
      <label>
        Artiste
        <input
          required
          maxLength={500}
          value={searched.artist}
          onChange={({ target }) => {
            setSearched({ ...searched, artist: target.value });
          }}
        />
      </label>
      <label>
        Titre
        <input
          required
          maxLength={500}
          value={searched.title}
          onChange={({ target }) => {
            setSearched({ ...searched, title: target.value });
          }}
        />
      </label>
    </Candidates>
  );
}

function ArtistChoice({ artist, choose }: { artist: string; choose: Choose }) {
  const [words, setWords] = useKept('artist-words', artist);
  return (
    <>
      <p>
        Le groupe choisi vaudra pour toutes les écoutes de « {artist} », passées et à venir. Les
        morceaux déjà corrigés ne changent pas.
      </p>
      <Candidates
        kind="artist"
        heading="Groupes et artistes trouvés"
        nothing="Aucun groupe trouvé. Essayez une autre orthographe."
        find={(api) => findIn(api, 'artist', words)}
        choose={choose}
      >
        <label>
          Nom du groupe
          <input
            type="search"
            required
            maxLength={200}
            value={words}
            onChange={({ target }) => {
              setWords(target.value);
            }}
          />
        </label>
      </Candidates>
    </>
  );
}

interface AlbumChoiceProps {
  id: string;
  choose: (album: Item) => Choose;
}

function AlbumChoice({ id, choose }: AlbumChoiceProps) {
  const api = useApi();
  const load = useCallback(() => fetchItem(api, 'album', id), [api, id]);
  const { data: album, error, reload } = useLoad(load, 'album');
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!album) return <p className="muted">Chargement…</p>;
  return <AlbumSearch album={album} choose={choose(album)} />;
}

function AlbumSearch({ album, choose }: { album: Item; choose: Choose }) {
  const [words, setWords] = useKept(
    'album-words',
    [...album.artists.map(({ name }) => name), album.name].join(' '),
  );
  return (
    <>
      <p>
        L’album choisi remplacera « {album.name} » pour toutes ses écoutes, passées et à venir. Vos
        notes, tags et supports le suivront. Les morceaux déjà corrigés gardent leur album.
      </p>
      <Candidates
        kind="album"
        heading="Albums trouvés"
        nothing="Aucun album trouvé. Essayez avec moins de mots."
        // The one to replace is of no use here.
        find={async (api) =>
          (await findIn(api, 'album', words)).filter((found) => found.id !== album.id)
        }
        choose={choose}
      >
        <label>
          Titre de l’album, artiste
          <input
            type="search"
            required
            maxLength={200}
            value={words}
            onChange={({ target }) => {
              setWords(target.value);
            }}
          />
        </label>
      </Candidates>
    </>
  );
}

async function findIn(
  api: ApiClient,
  kind: 'artist' | 'album',
  words: string,
): Promise<Candidate[]> {
  return (await search(api, kind, words)).map((found) => ({
    id: found.id,
    name: found.name,
    artists: found.artists,
    details: describe(found),
  }));
}
