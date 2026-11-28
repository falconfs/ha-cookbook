import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  findExistingIngredientNames,
  prepareShoppingIngredients,
  withoutAvailableIngredients,
} from '../../../custom_components/cookbook/frontend/services/recipe-shopping.js';

test('combines compatible ingredient rows and scales summed quantities', () => {
  const rows = prepareShoppingIngredients([
    { name: 'Mehl', amount: '1', unit: 'kg', note: 'gesiebt' },
    { name: ' mehl ', amount: '500', unit: 'g', note: 'gesiebt' },
    { name: 'Mehl', amount: '2', unit: 'kg', note: 'gesiebt' },
    { name: 'Mehl', amount: '1', unit: 'kg', note: 'ungesiebt' },
  ], 2);

  assert.deepEqual(rows, [
    { name: 'Mehl', amount: '6', unit: 'kg', note: 'gesiebt' },
    { name: 'mehl', amount: '1000', unit: 'g', note: 'gesiebt' },
    { name: 'Mehl', amount: '2', unit: 'kg', note: 'ungesiebt' },
  ]);
});

test('combines numeric quantities only when normalized name, unit and note match', () => {
  const rows = prepareShoppingIngredients([
    { name: 'Salz', amount: '0,5', unit: 'TL', note: '' },
    { name: ' salz ', amount: '1/2', unit: 'TL', note: '' },
    { name: 'Salz', amount: 'ca. 1', unit: 'TL', note: '' },
    { name: 'Salz', amount: '1-2', unit: 'TL', note: '' },
    { name: 'Salz', amount: 'nach Geschmack', unit: '', note: '' },
  ], 1);

  assert.deepEqual(rows.map(({ name, amount }) => [name, amount]), [
    ['Salz', '1'],
    ['Salz', 'ca. 1'],
    ['Salz', '1-2'],
    ['Salz', 'nach Geschmack'],
  ]);
});

test('matches only open to-do summaries by normalized ingredient name', () => {
  const names = findExistingIngredientNames(
    [{ name: ' Mehl ' }, { name: 'Salz' }, { name: 'Pfeffer' }],
    [
      { summary: 'mehl', status: 'needs_action' },
      { summary: 'SALZ  ', status: 'NEEDS_ACTION' },
      { summary: 'Pfeffer', status: 'completed' },
      { summary: 'Pfeffermühle', status: 'needs_action' },
    ],
  );

  assert.deepEqual([...names], ['mehl', 'salz']);
});

test('formats shopping quantities in the given locale', () => {
  const rows = prepareShoppingIngredients([{ name: 'Mehl', amount: '1.5', unit: 'kg', note: '' }], 1, 'de');
  assert.equal(rows[0].amount, '1,5');
});

test('withoutAvailableIngredients drops checked ingredients by flat index', () => {
  const recipe = {
    id: 'r',
    recipeInstructions: [
      { instruction: 'A', ingredients: [{ name: 'Tomaten' }, { name: 'Zwiebel' }] },
      { instruction: 'B', ingredients: [{ name: 'Salz' }] },
    ],
  };
  const result = withoutAvailableIngredients(recipe, [0, 2]);
  assert.deepEqual(result.recipeInstructions.map(step => step.ingredients.map(i => i.name)), [['Zwiebel'], []]);
  assert.equal(recipe.recipeInstructions[0].ingredients.length, 2);
});
