import { scaleFlatIngredient } from './recipe-scaling.js';

const NUMERIC_QUANTITY = /^\s*(?:(\d+)\s+)?(\d+)\/(\d+)\s*$|^\s*(\d+(?:[.,]\d+)?)\s*$/;

function normalized(value) {
  return String(value ?? '').trim().toLowerCase();
}

function numericQuantity(value) {
  const match = String(value ?? '').match(NUMERIC_QUANTITY);
  if (!match) return null;
  if (match[4] !== undefined) return Number(match[4].replace(',', '.'));
  const denominator = Number(match[3]);
  if (denominator === 0) return null;
  return (Number(match[1] || 0) + Number(match[2]) / denominator);
}

function formatQuantity(value) {
  if (!Number.isFinite(value)) return null;
  return value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
}

export function prepareShoppingIngredients(ingredients, factor = 1, locale) {
  const combined = new Map();
  (Array.isArray(ingredients) ? ingredients : []).forEach((ingredient) => {
    const item = {
      name: String(ingredient?.name ?? '').trim(),
      amount: String(ingredient?.amount ?? '').trim(),
      unit: String(ingredient?.unit ?? '').trim(),
      note: String(ingredient?.note ?? '').trim(),
    };
    if (!item.name) return;
    const key = JSON.stringify([normalized(item.name), item.unit, item.note]);
    const bucket = combined.get(key) || [];
    const currentAmount = numericQuantity(item.amount);
    const previous = currentAmount === null ? null : bucket.find(candidate => numericQuantity(candidate.amount) !== null);
    const previousAmount = previous && numericQuantity(previous.amount);
    if (previous && previousAmount !== null) {
      previous.amount = formatQuantity(currentAmount + previousAmount);
      return;
    }
    bucket.push(item);
    combined.set(key, bucket);
  });
  return [...combined.values()].flat().map(item => scaleFlatIngredient(item, factor, locale));
}

export function findExistingIngredientNames(ingredients, todoItems) {
  const openNames = new Set((Array.isArray(todoItems) ? todoItems : [])
    .filter(item => String(item?.status ?? '').toLowerCase() === 'needs_action')
    .map(item => normalized(item.summary))
    .filter(Boolean));
  return new Set((Array.isArray(ingredients) ? ingredients : [])
    .map(item => normalized(item?.name))
    .filter(name => name && openNames.has(name)));
}

export function formatIngredientDescription(ingredient) {
  return [ingredient.amount, ingredient.unit, ingredient.note]
    .map(value => String(value ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

/** Remove ingredients checked as available, addressed by their flat index across all steps. */
export function withoutAvailableIngredients(recipe, availableIndexes) {
  const available = new Set(availableIndexes);
  let index = 0;
  const recipeInstructions = (recipe.recipeInstructions || []).map(step => ({
    ...step,
    ingredients: (step.ingredients || []).filter(() => !available.has(index++)),
  }));
  return { ...recipe, recipeInstructions };
}
