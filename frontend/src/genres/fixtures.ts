import type { Sorting } from './api';

const family = (id: string, name: string, parent: string | null = null) => ({ id, name, parent });

export const SORTING: Sorting = {
  families: [
    family('metal', 'Metal'),
    family('metal-black', 'Black metal', 'metal'),
    family('metal-folk', 'Folk, viking et pagan', 'metal'),
    family('metal-groove', 'Groove metal', 'metal'),
    family('rock', 'Rock'),
    family('pop', 'Pop'),
    family('folk', 'Folk et country'),
    family('jazz', 'Jazz et blues'),
    family('others', 'Autres'),
  ],
  genres: {
    metal: ['metal'],
    'black metal': ['metal', 'metal-black'],
    'atmospheric black metal': ['metal', 'metal-black'],
    'folk metal': ['metal', 'metal-folk', 'folk'],
    rock: ['rock'],
    'pop rock': ['rock', 'pop'],
    pop: ['pop'],
    jazz: ['jazz'],
    comedy: ['others'],
  },
  changed: [],
};
