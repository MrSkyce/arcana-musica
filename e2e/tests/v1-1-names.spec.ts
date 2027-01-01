import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const WRONG = 'Radio Phares';
const rows = (page: Page) => page.locator('.listens > li');
const row = (page: Page, title: string) => rows(page).filter({ hasText: title });

async function openCorrections(app: App, page: Page) {
  await app.menu();
  await page.getByRole('link', { name: 'Voir les corrections' }).tap();
  await expect(page.getByRole('heading', { name: 'Corrections', level: 1 })).toBeVisible();
}

async function cancel(page: Page, name: string) {
  await page.getByRole('button', { name: `Annuler la correction de « ${name} »` }).tap();
  await page.getByRole('button', { name: 'Confirmer ?' }).tap();
  await expect(page.getByText(`Annuler la correction de « ${name} »`)).toHaveCount(0);
}

test(
  'corrects the name of a band for all its listens',
  covers({
    'metadata-enrichment': [
      'Nom corrigé partout',
      'Morceaux retrouvés',
      'Titre introuvable chez le groupe',
      'Synchronisation après une correction',
      'Liste des corrections',
      "Annulation d'une correction",
    ],
  }),
  async ({ app, page }) => {
    await app.heard(
      listen('Marée basse', 10, WRONG),
      listen('Le large', 30, WRONG),
      listen('Jingle', 60, WRONG),
    );
    await app.runJob();
    await app.signIn();
    await expect(page.getByText(/Non reconnue/)).toHaveCount(3);

    await page.getByRole('link', { name: 'Corriger « Marée basse »' }).tap();
    await page.getByLabel('Le groupe').tap();
    await app.checkScreen();
    await page.getByLabel('Nom du groupe').fill('Phares');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await expect(page.getByText('France')).toBeVisible();
    await app.checkScreen();
    await page.getByRole('button', { name: `Choisir « ${PHARES} », France` }).tap();
    await expect(page.getByRole('heading', { name: 'Correction enregistrée' })).toBeVisible();
    await app.checkScreen();

    // At once, before any search.
    await app.goTo('Écoutes');
    await expect(rows(page).getByRole('link', { name: PHARES })).toHaveCount(3);

    // A new listen comes with the same name.
    await app.runJob();
    await app.heard(listen('Reprendre', 1, WRONG));
    await app.runJob();
    await page.reload();
    await expect(rows(page).getByRole('link', { name: PHARES })).toHaveCount(4);
    await expect(row(page, 'Reprendre')).toContainText('Second souffle');
    await expect(row(page, 'Marée basse')).toContainText('Grandes marées');
    await expect(page.getByText(/Non reconnue/)).toHaveCount(1);
    await expect(row(page, 'Jingle')).toContainText('Non reconnue');

    await page.getByRole('link', { name: PHARES }).first().tap();
    await expect(page.getByRole('heading', { name: '4 écoutes' })).toBeVisible();
    await expect(page.getByText(/Non reconnu$/)).toHaveCount(1);
    await app.checkScreen();
    await app.menu();
    await page.getByRole('link', { name: 'Voir les écoutes non reconnues' }).tap();
    await expect(page.getByRole('link', { name: 'Corriger « Jingle »' })).toBeVisible();
    await expect(page.getByText('1 morceau introuvable')).toBeVisible();

    await openCorrections(app, page);
    await expect(page.getByText(`Remplacé par « ${PHARES} »`)).toBeVisible();
    await app.checkScreen();
    await cancel(page, WRONG);
    await app.goTo('Écoutes');
    await expect(rows(page)).toHaveCount(4);
    await expect(rows(page).getByRole('link', { name: PHARES })).toHaveCount(0);
  },
);

test(
  'keeps the tracks that were already corrected',
  covers({ 'metadata-enrichment': ['Morceau déjà corrigé'] }),
  async ({ app, page }) => {
    await app.heard(listen('Néon un', 10, WRONG), listen('Le large', 30, WRONG));
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: 'Corriger « Néon un »' }).tap();
    await page.getByLabel('Artiste').fill('Nocturne Plastique');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await page.getByRole('button', { name: /Choisir « Néon un »/ }).tap();
    await expect(page.getByRole('heading', { name: 'Correction enregistrée' })).toBeVisible();

    await app.goTo('Écoutes');
    await page.getByRole('link', { name: 'Corriger « Le large »' }).tap();
    await page.getByLabel('Le groupe').tap();
    await page.getByLabel('Nom du groupe').fill('Phares');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await page.getByRole('button', { name: `Choisir « ${PHARES} », France` }).tap();
    await expect(page.getByRole('heading', { name: 'Correction enregistrée' })).toBeVisible();
    await app.runJob();

    await app.goTo('Écoutes');
    await expect(row(page, 'Le large')).toContainText(PHARES);
    await expect(row(page, 'Néon un')).toContainText('Nocturne Plastique');

    // The same goes for an album: this track keeps the one of its correction.
    await row(page, 'Néon un').getByRole('link', { name: 'Corriger « Néon un »' }).tap();
    await expect(page.getByLabel('Le groupe')).toBeVisible();
    await expect(page.getByLabel('L’album')).toHaveCount(0);
  },
);

test(
  'replaces an album for all its listens, with what was typed',
  covers({
    'metadata-enrichment': [
      'Album corrigé partout',
      "Saisies sur l'ancien album",
      'Liste des corrections',
      "Annulation d'une correction",
    ],
  }),
  async ({ app, page }) => {
    const OLD = 'Grandes marées';
    const NEW = 'Second souffle';
    await app.heard(listen('Marée basse', 10), listen('Sel', 30));
    await app.runJob();
    await app.signIn();
    // From the page of the band too, but only for an album that was heard.
    await page.getByRole('link', { name: PHARES }).first().tap();
    await page.getByRole('button', { name: NEW }).tap();
    await expect(page.locator('.tracks')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ce n’est pas le bon album ?' })).toHaveCount(0);
    await page.getByRole('button', { name: NEW }).tap();
    await page.getByRole('button', { name: OLD }).tap();
    await expect(page.getByRole('link', { name: 'Ce n’est pas le bon album ?' })).toBeVisible();
    await app.checkScreen();

    await app.goTo('Bibliothèque');
    await page.getByRole('link', { name: OLD }).tap();
    await app.saving(() => page.getByLabel('Vinyle').tap());

    await page.getByRole('link', { name: 'Ce n’est pas le bon album ?' }).tap();
    await expect(page.getByRole('heading', { name: 'Remplacer un album' })).toBeVisible();
    await page.getByLabel('Titre de l’album, artiste').fill('Phares');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await expect(page.getByRole('button', { name: `Choisir « ${OLD} »` })).toHaveCount(0);
    await app.checkScreen();
    await page.getByRole('button', { name: `Choisir « ${NEW} »` }).tap();
    await expect(page.getByText(`« ${OLD} » est remplacé par`)).toBeVisible();
    await app.checkScreen();

    await page.getByRole('link', { name: NEW }).tap();
    await expect(page.getByRole('heading', { name: NEW })).toBeVisible();
    await expect(page.getByText(/^2 écoutes/)).toBeVisible();
    await expect(page.getByLabel('Vinyle')).toBeChecked();
    await app.goTo('Bibliothèque');
    await expect(page.getByRole('link', { name: NEW })).toBeVisible();
    await expect(page.getByRole('link', { name: OLD })).toHaveCount(0);
    await app.goTo('Écoutes');
    await expect(rows(page).filter({ hasText: NEW })).toHaveCount(2);

    await openCorrections(app, page);
    await expect(page.getByText(`Remplacé par « ${NEW} », de ${PHARES}`)).toBeVisible();
    await app.checkScreen();
    await cancel(page, OLD);
    await app.goTo('Écoutes');
    await expect(rows(page).filter({ hasText: OLD })).toHaveCount(2);
  },
);
