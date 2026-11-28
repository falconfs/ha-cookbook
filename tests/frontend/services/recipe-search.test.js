import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  collectTags,
  dedupeKeywords,
  normalizeSearchText,
  recipeHasTag,
  recipeMatchesQuery,
} from '../../../custom_components/cookbook/frontend/services/recipe-search.js';

const recipes = [
  { id: '1', name: 'Kürbissuppe', keywords: 'Vegan, Suppe', ingredient_names: ['Kürbis', 'Ingwer'] },
  { id: '2', name: 'Curry', recipeCategory: 'Hauptgericht', keywords: 'vegan', ingredient_names: ['frischer Ingwer'] },
  { id: '3', name: 'Pfannkuchen', keywords: 'Zucchini, apfel, Äpfel' },
];

const matching = query => recipes.filter(recipe => recipeMatchesQuery(recipe, query)).map(r => r.id);

test('normalizeSearchText folds case and diacritics', () => {
  assert.equal(normalizeSearchText('  Kürbis CRÈME '), 'kurbis creme');
  assert.equal(normalizeSearchText(undefined), '');
});

test('search matches ingredient names', () => {
  assert.deepEqual(matching('Ingwer'), ['1', '2']);
});

test('search ignores diacritics and case', () => {
  assert.deepEqual(matching('kurbis'), matching('Kürbis'));
  assert.deepEqual(matching('kurbis'), ['1']);
  assert.deepEqual(matching('HAUPT'), ['2']);
});

test('empty query matches everything', () => {
  assert.deepEqual(matching(''), ['1', '2', '3']);
});

test('collectTags merges case-only duplicates keeping the first spelling', () => {
  const tags = collectTags(recipes, 'de');
  assert.deepEqual(tags.filter(tag => tag.toLowerCase() === 'vegan'), ['Vegan']);
});

test('collectTags sorts with the locale', () => {
  assert.deepEqual(collectTags([recipes[2]], 'de'), ['apfel', 'Äpfel', 'Zucchini']);
});

test('recipeHasTag compares case-insensitively', () => {
  assert.deepEqual(recipes.filter(recipe => recipeHasTag(recipe, 'Vegan')).map(r => r.id), ['1', '2']);
  assert.equal(recipeHasTag(recipes[2], 'apfel'), true);
  assert.equal(recipeHasTag(recipes[2], 'Birne'), false);
});

test('dedupeKeywords drops case-only duplicates', () => {
  assert.deepEqual(dedupeKeywords(['e2e-tag', 'E2E-Tag', ' other ', '']), ['e2e-tag', 'other']);
});
