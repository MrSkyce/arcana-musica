import { useEffect, useId, useRef, useState } from 'react';

import { useUnsaved } from '../update/busy';
import { searchFor } from './search';

const SEARCH_FROM = 10;

export interface Choice {
  value: string;
  name: string;
  /** How many bands it shows. */
  bands?: number;
}
export interface ChoiceGroup {
  title?: string;
  choices: Choice[];
}

interface Props {
  label: string;
  groups: ChoiceGroup[];
  /** The current choices. */
  chosen: string[];
  /** The choice that removes the filter. */
  all?: string;
  /** Names the search field of a long list. */
  search?: string;
  onChoose: (value: string) => void;
}

/** A filter: a button that tells the current choice, and a panel to change it. */
export function Picker({ showChoice = true, ...props }: Props & { showChoice?: boolean }) {
  const [open, setOpen] = useState(false);
  const { label, groups, chosen } = props;
  const names = groups
    .flatMap(({ choices }) => choices)
    .filter(({ value }) => chosen.includes(value))
    .map(({ name }) => name);
  // An old address may name what is no longer offered.
  const current = names.length > 0 ? names.join(', ') : chosen.join(', ');
  const active = showChoice && current !== '';
  return (
    <>
      <button
        type="button"
        className={active ? 'secondary picker active' : 'secondary picker'}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        {active ? `${label} : ${current}` : label} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <Panel
          {...props}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function Panel({
  label,
  groups,
  chosen,
  all,
  search,
  onChoose,
  onClose,
}: Props & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [words, setWords] = useState('');
  // A new version of the application waits until the panel is closed.
  useUnsaved();

  useEffect(() => {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    panel.showModal();
    // Not the search field: a phone would open its keyboard over the choices.
    const first = panel.querySelector<HTMLElement>('[aria-current]') ?? panel.querySelector('li *');
    (first as HTMLElement | null)?.focus();
  }, []);

  const close = () => {
    // The browser gives the focus back to the filter.
    dialog.current?.close();
    // It only tells later that the panel is closed: the filter could not open it in between.
    onClose();
  };
  const long = groups.flatMap(({ choices }) => choices).length > SEARCH_FROM;
  const isNamed = searchFor(words);
  const shown = groups
    .map((group) => ({ ...group, choices: group.choices.filter(({ name }) => isNamed(name)) }))
    .filter(({ choices }) => choices.length > 0);

  const option = ({ value, name, bands }: Choice, current: boolean) => (
    <li key={value}>
      <button
        type="button"
        aria-current={current || undefined}
        onClick={() => {
          close();
          onChoose(value);
        }}
      >
        <span>
          {name}
          {bands !== undefined && (
            <>
              {' '}
              <span className="muted">({bands})</span>
            </>
          )}
        </span>
        {current && <span aria-hidden="true">✓</span>}
      </button>
    </li>
  );

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClose={onClose}
      onClick={({ target }) => {
        // What surrounds the panel belongs to it, but not to what it holds.
        if (target === dialog.current) close();
      }}
    >
      <div>
        <header>
          <h2 id={title}>{label}</h2>
          <button type="button" className="secondary" onClick={close}>
            Fermer
          </button>
        </header>
        {search && long && (
          <label>
            {search}
            <input
              type="search"
              value={words}
              onChange={({ target }) => {
                setWords(target.value);
              }}
            />
          </label>
        )}
        <div className="choices">
          {all !== undefined && !words.trim() && (
            <ul>{option({ value: '', name: all }, chosen.length === 0)}</ul>
          )}
          {shown.map((group) => (
            <section key={group.choices[0]?.value}>
              {group.title && <h3>{group.title}</h3>}
              <ul>
                {group.choices.map((choice) => option(choice, chosen.includes(choice.value)))}
              </ul>
            </section>
          ))}
          {shown.length === 0 && words && <p role="status">Aucun choix ne correspond.</p>}
        </div>
      </div>
    </dialog>
  );
}
