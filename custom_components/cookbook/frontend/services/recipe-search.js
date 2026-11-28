/**
 * recipe-search.js — pure helpers for grid search and tag handling.
 * Matching ignores letter case and diacritics.
 */

const DIACRITICS = /\p{Diacritic}/gu;
const KEYWORD_SEPARATOR = ',';

export function normalizeSearchText(value) {
  return String(value ?? '').normalize('NFD').replace(DIACRITICS, '').toLowerCase().trim();
}

function splitKeywords(keywords) {
  return String(keywords ?? '').split(KEYWORD_SEPARATOR).map(keyword => keyword.trim()).filter(Boolean);
}

function searchableFields(recipe) {
  return [
    recipe.id,
    recipe.name,
    recipe.recipeCategory,
    recipe.keywords,
    ...(Array.isArray(recipe.ingredient_names) ? recipe.ingredient_names : []),
  ];
}

export function recipeMatchesQuery(recipe, query) {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  return searchableFields(recipe).some(field => normalizeSearchText(field).includes(needle));
}

/** Unique values ignoring case; the first spelling wins. */
export function dedupeKeywords(values) {
  const seen = new Set();
  const result = [];
  values.map(value => String(value ?? '').trim()).filter(Boolean).forEach((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(value);
  });
  return result;
}

export function collectTags(recipes, locale) {
  const tags = dedupeKeywords(recipes.flatMap(recipe => splitKeywords(recipe.keywords)));
  return tags.sort((left, right) => left.localeCompare(right, locale));
}

export function recipeHasTag(recipe, tag) {
  const key = String(tag ?? '').trim().toLowerCase();
  return splitKeywords(recipe.keywords).some(keyword => keyword.toLowerCase() === key);
}
