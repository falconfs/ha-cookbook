const RANGE_PATTERN = /^(.*?)\s*([-–])\s*(.*?)$/;
const APPROXIMATE_PATTERN = /^ca\.\s*/i;
const MIXED_FRACTION_PATTERN = /^(\d+)\s+(\d+)\/(\d+)$/;
const FRACTION_PATTERN = /^(\d+)\/(\d+)$/;
const DECIMAL_PATTERN = /^\d+(?:[.,]\d+)?$/;
const MAX_DECIMAL_PLACES = 10;

export function isUsableRecipeYield(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function getServingScaleFactor(baseYield, targetYield) {
  if (!isUsableRecipeYield(baseYield)) return 1;
  return Math.max(1, targetYield) / baseYield;
}

function parseQuantity(value) {
  const mixedFraction = value.match(MIXED_FRACTION_PATTERN);
  if (mixedFraction) {
    const whole = Number(mixedFraction[1]);
    const numerator = Number(mixedFraction[2]);
    const denominator = Number(mixedFraction[3]);
    return denominator === 0 ? null : whole + numerator / denominator;
  }

  const fraction = value.match(FRACTION_PATTERN);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    return denominator === 0 ? null : numerator / denominator;
  }

  if (!DECIMAL_PATTERN.test(value)) return null;
  return Number(value.replace(',', '.'));
}

const DEFAULT_LOCALE = 'en';
const FRACTION_TOLERANCE = 0.02;
const FRACTION_MAX_VALUE = 10;
const SIGNIFICANT_DIGITS = 2;
const COMMON_FRACTIONS = [
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
];
const SMALL_METRIC_UNITS = new Set(['g', 'mg', 'ml', 'gramm', 'milliliter']);
const LARGE_METRIC_UNITS = new Set(['kg', 'l', 'cl', 'dl', 'liter', 'kilogramm']);

function normalizedUnit(unit) {
  return String(unit ?? '').trim().toLowerCase().replace(/\.$/, '');
}

function formatNumber(value, locale, maximumFractionDigits) {
  return new Intl.NumberFormat(locale || DEFAULT_LOCALE, {
    maximumFractionDigits,
    useGrouping: false,
  }).format(value);
}

function roundToStep(value, step) {
  return Math.round(value / step) * step;
}

function formatSmallMetric(value, locale) {
  if (value < 1) return formatNumber(Math.max(0.1, roundToStep(value, 0.1)), locale, 1);
  if (value < 10) return formatNumber(Math.round(value), locale, 0);
  if (value < 100) return formatNumber(roundToStep(value, 5), locale, 0);
  return formatNumber(roundToStep(value, 10), locale, 0);
}

function commonFraction(value) {
  if (value >= FRACTION_MAX_VALUE) return null;
  const whole = Math.floor(value);
  const rest = value - whole;
  const match = COMMON_FRACTIONS.find(([fraction]) => Math.abs(rest - fraction) <= FRACTION_TOLERANCE);
  if (!match) return null;
  return whole === 0 ? match[1] : `${whole}${match[1]}`;
}

function formatGeneral(value, locale) {
  if (value >= FRACTION_MAX_VALUE) return formatNumber(Math.round(value), locale, 0);
  const rounded = Number(value.toPrecision(SIGNIFICANT_DIGITS));
  return formatNumber(rounded, locale, 2);
}

function formatScaledQuantity(value, { locale, unit } = {}) {
  if (!Number.isFinite(value)) return null;
  const unitKey = normalizedUnit(unit);
  if (Number.isInteger(value)) return formatNumber(value, locale, 0);
  if (SMALL_METRIC_UNITS.has(unitKey)) return formatSmallMetric(value, locale);
  if (!LARGE_METRIC_UNITS.has(unitKey)) {
    const fraction = commonFraction(value);
    if (fraction) return fraction;
  }
  return formatGeneral(value, locale);
}

function localizeSingleQuantity(value, locale) {
  if (!DECIMAL_PATTERN.test(value)) return value;
  return formatNumber(Number(value.replace(',', '.')), locale, MAX_DECIMAL_PLACES);
}

function scaleSingleQuantity(value, factor, options) {
  const quantity = parseQuantity(value);
  if (quantity === null) return null;
  if (factor === 1) return localizeSingleQuantity(value, options.locale);
  return formatScaledQuantity(quantity * factor, options);
}

/**
 * Scale a quantity string and format it for display.
 * @param {string} text quantity as stored (e.g. "1,5", "1/2", "ca. 2-3")
 * @param {number} factor serving scale factor
 * @param {{locale?: string, unit?: string}} [options]
 */
export function scaleQuantityText(text, factor, options = {}) {
  if (typeof text !== 'string') return text;

  const trimmed = text.trim();
  const prefix = APPROXIMATE_PATTERN.test(trimmed) ? 'ca. ' : '';
  const quantityText = prefix ? trimmed.replace(APPROXIMATE_PATTERN, '') : trimmed;
  const range = quantityText.match(RANGE_PATTERN);

  if (range) {
    const lower = scaleSingleQuantity(range[1].trim(), factor, options);
    const upper = scaleSingleQuantity(range[3].trim(), factor, options);
    if (lower === null || upper === null) return text;
    return `${prefix}${lower}-${upper}`;
  }

  const scaled = scaleSingleQuantity(quantityText, factor, options);
  return scaled === null ? text : `${prefix}${scaled}`;
}

export function scaleFlatIngredient(ingredient, factor, locale) {
  return {
    ...ingredient,
    amount: scaleQuantityText(ingredient.amount, factor, { locale, unit: ingredient.unit }),
  };
}

export function scaleGroupedIngredient(grouped, factor, locale) {
  return grouped.map(step => ({
    ...step,
    ingredients: Array.isArray(step.ingredients)
      ? step.ingredients.map(ingredient => scaleFlatIngredient(ingredient, factor, locale))
      : [],
  }));
}
