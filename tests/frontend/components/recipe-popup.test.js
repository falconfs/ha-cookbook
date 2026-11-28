import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { RecipePopup } from '../../../custom_components/cookbook/frontend/components/recipe-popup.js';
import { createI18n } from '../../../custom_components/cookbook/frontend/i18n/i18n.js';

class FakeClassList {
  constructor(owner) {
    this._owner = owner;
    this._values = new Set();
  }

  add(...values) {
    values.forEach((value) => this._values.add(value));
    this._sync();
  }

  remove(...values) {
    values.forEach((value) => this._values.delete(value));
    this._sync();
  }

  toggle(value, force) {
    const shouldAdd = force === undefined ? !this._values.has(value) : force;
    if (shouldAdd) this._values.add(value);
    else this._values.delete(value);
    this._sync();
    return shouldAdd;
  }

  contains(value) {
    return this._values.has(value);
  }

  _sync() {
    this._owner._className = [...this._values].join(' ');
  }
}

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.attributes = new Map();
    this.dataset = {};
    this.style = { cssText: '', display: '' };
    this.classList = new FakeClassList(this);
    this._className = '';
    this._textContent = '';
    this.hidden = false;
    this.open = false;
    this.disabled = false;
    this.value = '';
    this._listeners = new Map();
  }

  get className() {
    return this._className;
  }

  set className(value) {
    this._className = value;
    this.classList._values = new Set(value.split(/\s+/).filter(Boolean));
  }

  get textContent() {
    return this._textContent || this.children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this.children = [];
    this._textContent = String(value);
  }

  set innerHTML(value) {
    this.children = [];
    this._textContent = String(value) === '' ? '' : String(value);
  }

  get innerHTML() {
    return this.textContent;
  }

  set id(value) {
    this.setAttribute('id', value);
  }

  get id() {
    return this.getAttribute('id') || '';
  }

  set href(value) {
    this.setAttribute('href', value);
  }

  set target(value) {
    this.setAttribute('target', value);
  }

  set rel(value) {
    this.setAttribute('rel', value);
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  append(...children) {
    children.forEach((child) => this.appendChild(child));
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  addEventListener(type, listener) {
    const listeners = this._listeners.get(type) || [];
    listeners.push(listener);
    this._listeners.set(type, listeners);
  }
  dispatchEvent(event) {
    (this._listeners.get(event.type) || []).forEach((listener) => listener(event));
  }
  click() { this.dispatchEvent({ type: 'click', target: this }); }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() {
    if (this.parentElement) {
      this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
    }
  }

  querySelectorAll(selector) {
    const matches = [];
    const visit = (element) => {
      element.children.forEach((child) => {
        if (matchesSelector(child, selector)) matches.push(child);
        visit(child);
      });
    };
    visit(this);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function matchesSelector(element, selector) {
  if (selector.startsWith('.')) return element.classList.contains(selector.slice(1));
  return element.tagName.toLowerCase() === selector.toLowerCase();
}

function createDocument() {
  return {
    createElement: (tagName) => new FakeElement(tagName),
    createElementNS: (_namespace, tagName) => {
      const element = new FakeElement(tagName);
      Object.defineProperty(element, 'className', {
        get: () => ({ baseVal: element.getAttribute('class') || '' }),
      });
      return element;
    },
  };
}

function createApi() {
  return {
    imageUrl: (id) => `/local/recipe-${id}.jpg`,
    updateRecipeMeta: async () => ({}),
    getTodoLists: () => [],
    getTodoItems: async () => [],
    addTodoItem: async () => {},
  };
}

function createFailingApi() {
  return {
    imageUrl: (id) => `/local/recipe-${id}.jpg`,
    updateRecipeMeta: async () => { throw new Error('Speichern fehlgeschlagen'); },
  };
}

function createRecipe(overrides = {}) {
  return {
    id: 42,
    name: 'Tomatensuppe',
    description: 'Eine schnelle Suppe.',
    recipeInstructions: [{
      ingredients: [{ name: 'Tomaten', amount: '', unit: '', note: '' }],
      instruction: 'Kochen.',
    }],
    keywords: 'Suppe, vegetarisch',
    url: 'https://example.test/recipe/42',
    nutrition: {
      calories: '180',
      proteinContent: '4',
      carbohydrateContent: '22',
      fatContent: '7',
    },
    ...overrides,
  };
}

function createScalableRecipe(overrides = {}) {
  return createRecipe({
    recipeYield: 4,
    recipeInstructions: [
      {
        ingredients: [{ name: 'Mehl', amount: '2', unit: 'g', note: 'gesiebt' }],
        instruction: 'Mehl einrühren.',
      },
    ],
    ...overrides,
  });
}

function createPopup(i18n = createI18n({ locale: 'de' })) {
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, createApi(), '', 'large', null, {}, { i18n });
  popup._populate(createRecipe());
  return { mount, popup };
}

test('scrolls the recipe image together with the dialog content', () => {
  const { popup } = createPopup();
  const scrollableBody = popup._dialog.querySelector('.metro-dialog__body');

  assert.equal(scrollableBody.querySelector('.metro-dialog__header'), popup._els.header);
  assert.notEqual(popup._els.header.parentElement, popup._dialog);
});

function createChecklistPopup() {
  const { mount, popup } = createPopup();
  const recipe = createRecipe({
    recipeYield: 2,
    recipeInstructions: [
      { instruction: 'Schneiden.', ingredients: [
        { name: 'Tomaten', amount: '2', unit: '', note: '' },
        { name: 'Zwiebel', amount: '1', unit: '', note: 'rot' },
      ] },
      { instruction: 'Kochen.', ingredients: [{ name: 'Salz', amount: '', unit: '', note: '' }] },
    ],
  });
  popup._currentRecipe = recipe;
  popup._populate(recipe);
  return { mount, popup, recipe };
}

function ingredientCheckboxes(panel) {
  return panel.querySelectorAll('.metro-checkbox').filter(box => box.dataset.ingredientIndex !== undefined);
}

test('ingredients tab renders one accessible checkbox per ingredient', () => {
  const { popup } = createChecklistPopup();
  const boxes = ingredientCheckboxes(popup._els.ingredientsPanel);
  assert.equal(boxes.length, 3);
  assert.equal(boxes[1].getAttribute('aria-label'), 'Zutat erledigt');
  assert.match(popup._els.ingredientsPanel.textContent, /1 Zwiebel \(rot\)/);
});

test('ingredient checks are shared between the ingredients and steps tabs', () => {
  const { popup, recipe } = createChecklistPopup();
  const [, onion] = ingredientCheckboxes(popup._els.ingredientsPanel);
  onion.checked = true;
  onion.dispatchEvent({ type: 'change' });

  assert.deepEqual(popup._progress.get(recipe.id).ingredients, [1]);
  const stepBoxes = ingredientCheckboxes(popup._els.instructionsPanel);
  assert.equal(stepBoxes[1].checked, true);

  stepBoxes[1].checked = false;
  stepBoxes[1].dispatchEvent({ type: 'change' });
  assert.equal(ingredientCheckboxes(popup._els.ingredientsPanel)[1].checked, false);
});

test('changing servings keeps ingredient checks in both tabs', () => {
  const { popup } = createChecklistPopup();
  const [tomatoes] = ingredientCheckboxes(popup._els.ingredientsPanel);
  tomatoes.checked = true;
  tomatoes.dispatchEvent({ type: 'change' });
  popup._setTargetYield(4);
  assert.equal(ingredientCheckboxes(popup._els.ingredientsPanel)[0].checked, true);
  assert.equal(ingredientCheckboxes(popup._els.instructionsPanel)[0].checked, true);
  assert.match(popup._els.ingredientsPanel.textContent, /4 Tomaten/);
});

test('cooked marking clears ingredient checks in the ingredients tab', async () => {
  const { popup } = createChecklistPopup();
  popup._api = { ...popup._api, updateRecipeMeta: async () => ({}) };
  const [tomatoes] = ingredientCheckboxes(popup._els.ingredientsPanel);
  tomatoes.checked = true;
  tomatoes.dispatchEvent({ type: 'change' });
  await popup._onMarkCooked();
  assert.equal(ingredientCheckboxes(popup._els.ingredientsPanel)[0].checked, false);
});

test('shopping dialog only offers ingredients that are not checked as available', () => {
  const { popup } = createChecklistPopup();
  const [tomatoes] = ingredientCheckboxes(popup._els.ingredientsPanel);
  tomatoes.checked = true;
  tomatoes.dispatchEvent({ type: 'change' });
  popup._els.shoppingBtn.click();
  assert.deepEqual(popup._shoppingDialog._ingredients.map(item => item.name), ['Zwiebel', 'Salz']);
});

test('opening twice or while detached does not call showModal on an open or disconnected dialog', async () => {
  const { popup } = createPopup();
  let calls = 0;
  popup._dialog.showModal = function () {
    if (this.open) throw new Error('already open');
    if (this.isConnected === false) throw new Error('not in a Document');
    calls += 1;
    this.open = true;
  };
  popup._dialog.isConnected = false;
  await popup.open('r1');
  assert.equal(calls, 0);
  popup._dialog.isConnected = true;
  await popup.open('r1');
  await popup.open('r1');
  assert.equal(calls, 1);
});

test('opens a separate shopping dialog from the recipe actions', () => {
  const { mount, popup } = createPopup();

  const shoppingButton = popup._els.shoppingBtn;
  const buttonIcon = shoppingButton.children[0];
  assert.equal(buttonIcon?.tagName, 'SVG');
  assert.equal(buttonIcon?.getAttribute('class'), 'metro-shopping-cart-icon');
  assert.equal(buttonIcon?.getAttribute('viewBox'), '0 0 24 24');
  assert.equal(shoppingButton.children[0]?.getAttribute('aria-hidden'), 'true');
  assert.equal(buttonIcon?.querySelector('path')?.getAttribute('stroke-width'), '1');
  assert.equal(buttonIcon?.querySelectorAll('path').length, 3);
  assert.equal(buttonIcon?.querySelectorAll('circle').length, 2);
  assert.equal(shoppingButton.children[1]?.className, 'metro-actions__shopping-label');

  popup._els.shoppingBtn.click();

  assert.equal(popup._dialog.open, false);
  assert.equal(popup._shoppingDialog._dialog.open, true);
  assert.equal(popup._shoppingDialog._title.children[0]?.tagName, 'SVG');
  assert.equal(popup._shoppingDialog._title.children[0]?.getAttribute('class'), 'metro-shopping-cart-icon');
  assert.equal(popup._shoppingDialog._title.children[0]?.getAttribute('aria-hidden'), 'true');
  assert.equal(
    popup._shoppingDialog._title.children[1]?.textContent,
    popup._shoppingDialog._i18n.t('shopping.title'),
  );
  assert.equal(mount.children.length, 2);
});

test('marks matching open ingredients and transfers all remaining names with descriptions', async () => {
  const mount = new FakeElement('main');
  const items = [{ summary: ' TOMATO ', status: 'needs_action' }];
  const calls = [];
  const api = {
    ...createApi(),
    getTodoLists: () => [{ entityId: 'todo.groceries', name: 'Groceries', canCreate: true, canSetDescription: true }],
    getTodoItems: async () => [...items],
    addTodoItem: async (entityId, ingredient, options) => {
      calls.push({ entityId, ingredient, options });
      items.push({ summary: ingredient.name, status: 'needs_action' });
    },
  };
  const popup = new RecipePopup(mount, api, '', 'large', null, {}, {
    i18n: createI18n({ locale: 'en' }), defaultTodoEntity: 'todo.groceries',
  });
  popup._populate(createRecipe({ recipeInstructions: [{ instruction: '', ingredients: [
    { name: 'Tomato', amount: '2', unit: 'pcs', note: '' },
    { name: 'Salt', amount: '1', unit: 'tsp', note: 'fine' },
  ] }] }));
  popup._els.shoppingBtn.click();
  await new Promise(resolve => setImmediate(resolve));

  const dialog = popup._shoppingDialog._dialog;
  const rows = dialog.querySelector('.metro-ingredient-list').children;
  assert.equal(rows[0].children[0].className, 'metro-checkbox');
  const footer = dialog.querySelector('.metro-shopping-dialog__footer');
  assert.ok(footer);
  assert.equal(footer.children.length, 3);
  assert.match(dialog.querySelector('.metro-ingredient-list').className, /metro-shopping-dialog__list/);
  assert.equal(rows[0].children[1].children[0].className, 'metro-shopping-dialog__name');
  assert.equal(rows[0].children[1].children[0].textContent, 'Tomato');
  assert.equal(rows[0].children[1].children[1].className, 'metro-shopping-dialog__details');
  assert.equal(rows[0].children[1].children[1].textContent, '2 pcs');
  assert.equal(rows[0].children[0].disabled, true);
  assert.equal(rows[0].textContent.includes('Already on the list'), true);
  assert.equal(rows[1].children[0].disabled, false);
  assert.equal(rows[1].children[1].children[1].textContent, '1 tsp fine');
  footer.children[1].click();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].ingredient.name, 'Salt');
  assert.deepEqual(calls[0].options, { includeDescription: true });
});

test('selected transfer adds only checked ingredients', async () => {
  const mount = new FakeElement('main');
  const calls = [];
  const api = {
    ...createApi(),
    getTodoLists: () => [{ entityId: 'todo.groceries', name: 'Groceries', canCreate: true, canSetDescription: true }],
    getTodoItems: async () => [],
    addTodoItem: async (_entityId, ingredient) => calls.push(ingredient.name),
  };
  const popup = new RecipePopup(mount, api, '', 'large', null, {}, {
    i18n: createI18n({ locale: 'en' }), defaultTodoEntity: 'todo.groceries',
  });
  popup._populate(createRecipe({ recipeInstructions: [{ instruction: '', ingredients: [
    { name: 'Tomato', amount: '2', unit: 'pcs', note: '' },
    { name: 'Salt', amount: '1', unit: 'tsp', note: '' },
  ] }] }));
  popup._els.shoppingBtn.click();
  await new Promise(resolve => setImmediate(resolve));
  const dialog = popup._shoppingDialog._dialog;
  const rows = dialog.querySelector('.metro-ingredient-list').children;
  rows[1].children[0].checked = true;
  rows[1].children[0].dispatchEvent({ type: 'change' });
  dialog.querySelector('.metro-shopping-dialog__footer').children[0].click();
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(calls, ['Salt']);
});

test('updates recipe dialog labels when the UI language changes', () => {
  const { popup } = createPopup();
  assert.equal(popup._els.cookedBtn.textContent, 'Heute gekocht');

  popup.setI18n(createI18n({ locale: 'en' }));

  assert.equal(popup._els.cookedBtn.textContent, 'Cooked today');
  assert.equal(popup._els.tabs.children[0].textContent, 'Ingredients');
  assert.equal(popup._currentRecipe.name, 'Tomatensuppe');
});

test('last-cooked dates use the active locale without shifting calendar dates', () => {
  const { popup } = createPopup();
  popup._populate(createRecipe({ _ha_last_cooked: '2026-04-02' }));
  assert.match(popup._els.lastCookedEl.textContent, /^Zuletzt gekocht:/);

  popup.setI18n(createI18n({ locale: 'en' }));

  assert.match(popup._els.lastCookedEl.textContent, /^Last cooked:/);
  assert.match(popup._els.lastCookedEl.textContent, /2026/);
});

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

/** Let pending microtasks (async open/populate chains) settle. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

/**
 * API with controllable getRecipe responses: each recipe id maps to a
 * deferred that the test resolves (or rejects) in a chosen order.
 */
function createDeferredDetailApi() {
  const deferreds = new Map();
  return {
    api: {
      imageUrl: (id) => `/local/recipe-${id}.jpg`,
      updateRecipeMeta: async () => ({}),
      getRecipe: (id) => {
        if (!deferreds.has(id)) deferreds.set(id, createDeferred());
        return deferreds.get(id).promise;
      },
    },
    resolveDetail: (id, recipe) => deferreds.get(id).resolve(recipe),
    rejectDetail: (id, err) => deferreds.get(id).reject(err),
  };
}

beforeEach(() => {
  globalThis.document = createDocument();
});

afterEach(() => {
  delete globalThis.document;
});

test('renders the source link directly after the description with secure attributes', () => {
  const { popup } = createPopup();
  const { descEl } = popup._els;
  const source = descEl.parentElement.children[descEl.parentElement.children.indexOf(descEl) + 1];
  const link = source.querySelector('a');

  assert.equal(source.className, 'metro-dialog__source');
  assert.equal(link.getAttribute('href'), 'https://example.test/recipe/42');
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
});

test('Info tab shows author, cuisine and kitchen tools when present', () => {
  const { popup } = createPopup();
  popup._populate(createRecipe({
    author: { '@type': 'Person', name: 'Anna' },
    recipeCuisine: ['Deutsch'],
    tool: ['Topf', 'Sieb'],
  }));
  const sections = popup._els.infoPanel.querySelectorAll('section');
  const headings = sections.map((section) => section.querySelector('h3').textContent);
  assert.deepEqual(headings, ['Quelle', 'Autor', 'Küche', 'Küchengeräte', 'Tags', 'Nährwerte']);
  assert.match(sections[1].textContent, /Anna/);
  assert.match(sections[2].textContent, /Deutsch/);
  assert.equal(sections[3].querySelectorAll('.metro-chip').length, 2);
});

test('omits the source link for non-http(s) URL schemes', () => {
  const { popup } = createPopup();
  popup._populate(createRecipe({ url: 'javascript:alert(1)' }));
  assert.equal(popup._els.sourceEl.querySelectorAll('a').length, 0);

  popup._populate(createRecipe({ url: 'ftp://example.test/recipe/42' }));
  assert.equal(popup._els.sourceEl.querySelectorAll('a').length, 0);

  popup._populate(createRecipe({ url: 'not a URL' }));
  assert.equal(popup._els.sourceEl.querySelectorAll('a').length, 0);
});

test('shows a prominent source section plus labeled Tags and Nutrition sections', () => {
  const { popup } = createPopup();
  const sections = popup._els.infoPanel.querySelectorAll('section');
  const headings = sections.map((section) => section.querySelector('h3').textContent);

  assert.deepEqual(headings, ['Quelle', 'Tags', 'Nährwerte']);
  // Exactly one link in the Info tab: the source link in the first section.
  assert.equal(popup._els.infoPanel.querySelectorAll('a').length, 1);
  const sourceLink = sections[0].querySelector('a');
  assert.equal(sourceLink.getAttribute('href'), 'https://example.test/recipe/42');
  assert.equal(sourceLink.getAttribute('target'), '_blank');
  assert.equal(sourceLink.getAttribute('rel'), 'noopener noreferrer');
  // Tags and Nutrition follow the source section.
  assert.equal(sections[1].querySelectorAll('.metro-chip').length, 2);
  assert.equal(sections[2].querySelectorAll('dt').length, 4);
  assert.equal(sections[2].querySelectorAll('dd').length, 4);
});

test('omits empty Tags and Nutrition sections and the source link when data is absent', () => {
  const { popup } = createPopup();
  popup._populate(createRecipe({ keywords: '', nutrition: {}, url: '' }));

  assert.equal(popup._els.infoPanel.querySelectorAll('section').length, 0);
  assert.equal(popup._els.infoPanel.querySelectorAll('h3').length, 0);
  assert.equal(popup._els.infoPanel.querySelectorAll('a').length, 0);
  assert.equal(popup._els.descEl.parentElement.querySelectorAll('a').length, 0);
});

test('clears stale source content when a later recipe has no URL', () => {
  const { popup } = createPopup();
  popup._populate(createRecipe({ url: '' }));

  assert.equal(popup._els.descEl.parentElement.querySelectorAll('a').length, 0);
  assert.ok(popup._els.sourceEl);
  assert.equal(popup._els.sourceEl.children.length, 0);
});

test('clears source and Info content while loading the next recipe', () => {
  const { popup } = createPopup();
  popup._showLoading();

  assert.equal(popup._els.descEl.parentElement.querySelectorAll('a').length, 0);
  assert.ok(popup._els.sourceEl);
  assert.equal(popup._els.sourceEl.children.length, 0);
  assert.equal(popup._els.infoPanel.children.length, 0);
});

test('shows serving controls for a usable yield and changes target by one', () => {
  const { popup } = createPopup();
  popup._populate(createScalableRecipe());

  const { servingsCalculator, servingsMinus, servingsTarget, servingsPlus } = popup._els;
  assert.equal(servingsCalculator.hidden, false);
  assert.equal(servingsTarget.textContent, '4');
  assert.equal(servingsMinus.disabled, false);
  assert.equal(servingsPlus.disabled, false);

  servingsPlus.click();
  assert.equal(servingsTarget.textContent, '5');
  servingsMinus.click();
  assert.equal(servingsTarget.textContent, '4');
  popup._setTargetYield(1);
  servingsMinus.click();
  assert.equal(servingsTarget.textContent, '1');
  assert.equal(servingsMinus.disabled, true);
});

test('hides the calculator for fractional recipe yields', () => {
  const { popup } = createPopup();
  popup._populate(createScalableRecipe({ recipeYield: 2.5 }));

  assert.equal(popup._els.servingsCalculator.hidden, true);
  assert.equal(popup._els.servingsTarget.textContent, '');
});

test('clamps target servings to the minimum of one', () => {
  const { popup } = createPopup();
  popup._populate(createScalableRecipe());

  popup._setTargetYield(0);
  assert.equal(popup._els.servingsTarget.textContent, '1');
});

test('scales flat and grouped ingredient amounts without scaling instruction or nutrition text', () => {
  const { popup } = createPopup();
  popup._populate(createScalableRecipe());

  popup._els.servingsPlus.click();

  assert.equal(popup._els.instructionsPanel.querySelector('.metro-checkbox')?.className, 'metro-checkbox');
  assert.match(popup._els.ingredientsPanel.textContent, /3 g Mehl/);
  assert.match(popup._els.instructionsPanel.textContent, /3 g Mehl \(gesiebt\)/);
  assert.match(popup._els.instructionsPanel.textContent, /Mehl einrühren\./);
  assert.match(popup._els.infoPanel.textContent, /180 kcal/);
});

test('renders ingredient quantities with the decimal separator of the popup locale', () => {
  const recipe = createScalableRecipe({
    recipeInstructions: [{ ingredients: [{ name: 'Mehl', amount: '1.7', unit: 'kg', note: '' }], instruction: '' }],
  });
  const german = createPopup().popup;
  german._populate(recipe);
  assert.match(german._els.ingredientsPanel.textContent, /1,7 kg Mehl/);

  const english = createPopup(createI18n({ locale: 'en' })).popup;
  english._populate(recipe);
  assert.match(english._els.ingredientsPanel.textContent, /1\.7 kg Mehl/);
});

test('hides and disables serving controls for an unusable yield', () => {
  const { popup } = createPopup();
  popup._populate(createScalableRecipe({ recipeYield: 0 }));

  const { servingsCalculator, servingsMinus, servingsTarget, servingsPlus } = popup._els;
  assert.equal(servingsCalculator.hidden, true);
  assert.equal(servingsMinus.disabled, true);
  assert.equal(servingsPlus.disabled, true);
});

test('resets target servings when another recipe is populated and loading clears the calculator', () => {
  const { popup } = createPopup();
  popup._populate(createScalableRecipe({ recipeYield: 6 }));
  popup._els.servingsPlus.click();
  assert.equal(popup._els.servingsTarget.textContent, '7');

  popup._populate(createScalableRecipe({ id: 43, recipeYield: 2 }));
  assert.equal(popup._els.servingsTarget.textContent, '2');

  popup._showLoading();
  assert.equal(popup._els.servingsCalculator.hidden, true);
});

test('serving calculator state is local to each popup instance', () => {
  const first = createPopup().popup;
  const second = createPopup().popup;
  first._populate(createScalableRecipe({ recipeYield: 3 }));
  first._els.servingsPlus.click();

  second._populate(createScalableRecipe({ recipeYield: 8 }));

  assert.equal(first._els.servingsTarget.textContent, '4');
  assert.equal(second._els.servingsTarget.textContent, '8');
});

test('shows rating write-back failures without discarding the recipe view', async () => {
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, createFailingApi());
  popup._populate(createRecipe());

  await popup._onRatingChange(4);

  const alert = popup._els.actionsError;
  assert.equal(alert.getAttribute('role'), 'alert');
  assert.match(alert.textContent, /Speichern fehlgeschlagen/);
  assert.equal(popup._els.titleEl.textContent, 'Tomatensuppe');
});

test('shows cooked-date write-back failures without discarding the recipe view', async () => {
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, createFailingApi());
  popup._populate(createRecipe());

  await popup._onMarkCooked();

  assert.equal(popup._els.actionsError.getAttribute('role'), 'alert');
  assert.match(popup._els.actionsError.textContent, /Speichern fehlgeschlagen/);
  assert.equal(popup._els.titleEl.textContent, 'Tomatensuppe');
});

function createCookedPopup(lastCooked) {
  const writes = [];
  const api = { ...createApi(), _cache: { delete() {} }, updateRecipeMeta: async (id, meta) => { writes.push(meta); return {}; } };
  const popup = new RecipePopup(new FakeElement('main'), api, '', 'large', null, {}, { i18n: createI18n({ locale: 'de' }) });
  const recipe = createRecipe(lastCooked ? { _ha_last_cooked: lastCooked } : {});
  popup._currentRecipe = recipe;
  popup._populate(recipe);
  return { popup, writes, recipe };
}

test('tapping cooked again restores the previous last-cooked date', async () => {
  const { popup, writes, recipe } = createCookedPopup('2026-10-01');
  assert.equal(popup._els.cookedBtn.getAttribute('aria-pressed'), 'false');

  await popup._onCookedClick();
  assert.equal(popup._els.cookedBtn.getAttribute('aria-pressed'), 'true');
  assert.match(writes[0].lastCooked, /^\d{4}-\d{2}-\d{2}$/);

  await popup._onCookedClick();
  assert.deepEqual(writes[1], { lastCooked: '2026-10-01' });
  assert.equal(recipe._ha_last_cooked, '2026-10-01');
  assert.equal(popup._els.cookedBtn.getAttribute('aria-pressed'), 'false');
  assert.match(popup._els.lastCookedEl.textContent, /2026|01\.10/);
});

test('undoing cooked without a previous date clears it', async () => {
  const { popup, writes, recipe } = createCookedPopup(null);
  await popup._onCookedClick();
  await popup._onCookedClick();
  assert.deepEqual(writes[1], { lastCooked: null });
  assert.equal(recipe._ha_last_cooked, undefined);
  assert.equal(popup._els.lastCookedEl.textContent, '');
});

test('undo restores the step progress cleared by the cooked marking', async () => {
  const { popup, recipe } = createCookedPopup(null);
  popup._progress.setInstructionDone(recipe.id, 0, true);
  await popup._onCookedClick();
  assert.deepEqual(popup._progress.get(recipe.id).instructions, []);
  await popup._onCookedClick();
  assert.deepEqual(popup._progress.get(recipe.id).instructions, [0]);
});

test('a recipe already cooked today when opened cannot be undone to an unknown date', async () => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const { popup, writes } = createCookedPopup(today);
  assert.equal(popup._els.cookedBtn.getAttribute('aria-pressed'), 'true');
  await popup._onCookedClick();
  assert.equal(writes.length, 0);
});

test('edit action switches the shared dialog into editor mode without closing it', async () => {
  const mount = new FakeElement('main');
  const opened = [];
  const popup = new RecipePopup(mount, createApi(), '', 'large', null, {}, {});
  popup.setEditorFactory((host) => ({
    open: async (recipe) => { opened.push(recipe); host.appendChild(new FakeElement('form')); },
    close: () => { host.innerHTML = ''; },
  }));
  popup._dialog.showModal();
  popup._populate(createRecipe());

  await popup._onEditClick();

  assert.equal(opened.length, 1);
  assert.equal(opened[0].id, 42);
  assert.equal(popup.isOpen, true);
  assert.equal(popup._editorMode, true);
  assert.equal(popup._els.editorHost.hidden, false);
  assert.equal(popup._els.viewContainer.hidden, true);
});

test('saving exits editor mode, reloads the recipe and keeps the dialog open', async () => {
  const mount = new FakeElement('main');
  const fetched = [];
  const savedCalls = [];
  const api = {
    imageUrl: (id) => `/local/recipe-${id}.jpg`,
    updateRecipeMeta: async () => ({}),
    getRecipe: async (id) => { fetched.push(id); return createRecipe({ id, name: 'Aktualisiert' }); },
  };
  let savedCb;
  const popup = new RecipePopup(mount, api, '', 'large', null, {}, {
    onSaved: () => savedCalls.push('saved'),
  });
  popup.setEditorFactory((host, onSaved) => {
    savedCb = onSaved;
    return {
      open: async () => { host.appendChild(new FakeElement('form')); },
      close: () => { host.innerHTML = ''; },
    };
  });
  popup._dialog.showModal();
  popup._populate(createRecipe());
  await popup._onEditClick();

  // Simulate the editor finishing a save for recipe 42.
  await savedCb(42);

  assert.equal(popup._editorMode, false);
  assert.equal(popup.isOpen, true);
  assert.deepEqual(fetched, [42]);
  assert.deepEqual(savedCalls, ['saved']);
  assert.equal(popup._els.titleEl.textContent, 'Aktualisiert');
  assert.equal(popup._els.viewContainer.hidden, false);
  assert.equal(popup._els.editorHost.hidden, true);
});

function createEditingPopup(dirty) {
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, createApi(), '', 'large', () => {}, {}, { i18n: createI18n({ locale: 'de' }) });
  const editor = {
    dirty,
    open: async () => {},
    close: () => {},
    isDirty() { return this.dirty; },
  };
  popup.setEditorFactory(() => editor);
  return { mount, popup, editor };
}

test('Escape in a dirty editor asks before discarding and cancel keeps editing', async () => {
  const { mount, popup } = createEditingPopup(true);
  await popup.openEditor(createRecipe());
  let prevented = false;
  popup._dialog.dispatchEvent({ type: 'cancel', preventDefault: () => { prevented = true; } });

  assert.equal(prevented, true);
  assert.equal(popup.isOpen, true);
  const confirm = mount.querySelector('.metro-confirm');
  assert.ok(confirm, 'discard confirmation is shown');
  assert.match(confirm.textContent, /Ungespeicherte Änderungen/);

  popup._discardDialogElements.keep.click();
  assert.equal(popup.isOpen, true);
  assert.equal(popup._editorMode, true);
});

test('confirming the discard closes the dialog', async () => {
  const { popup } = createEditingPopup(true);
  await popup.openEditor(createRecipe());
  popup._dialog.dispatchEvent({ type: 'cancel', preventDefault: () => {} });
  popup._discardDialogElements.discard.click();
  assert.equal(popup.isOpen, false);
});

test('Escape in a clean editor closes without confirmation', async () => {
  const { mount, popup } = createEditingPopup(false);
  await popup.openEditor(createRecipe());
  let prevented = false;
  popup._dialog.dispatchEvent({ type: 'cancel', preventDefault: () => { prevented = true; } });
  assert.equal(prevented, false);
  assert.equal(mount.querySelector('.metro-confirm'), null);
});

test('backdrop click in a dirty editor asks before closing', async () => {
  const { mount, popup } = createEditingPopup(true);
  await popup.openEditor(createRecipe());
  popup._dialog.dispatchEvent({ type: 'click', target: popup._dialog });
  assert.equal(popup.isOpen, true);
  assert.ok(mount.querySelector('.metro-confirm'));
});

test('saving passes the saved recipe id to onSaved', async () => {
  const savedIds = [];
  const api = { ...createApi(), getRecipe: async id => createRecipe({ id }) };
  const popup = new RecipePopup(new FakeElement('main'), api, '', 'large', null, {}, {
    onSaved: id => savedIds.push(id),
  });
  let savedCb;
  popup.setEditorFactory((host, onSaved) => { savedCb = onSaved; return { open: async () => {}, close: () => {} }; });
  await popup.openEditor(null);
  await savedCb('901');
  assert.deepEqual(savedIds, ['901']);
});

test('delete requires the exact recipe name before it fires', async () => {
  const mount = new FakeElement('main');
  const calls = [];
  const popup = new RecipePopup(mount, createApi(), '', 'large', null, {}, {
    onDelete: recipe => calls.push(['delete', recipe.id]),
  });
  popup._dialog.showModal();
  popup._populate(createRecipe());

  popup._onDeleteClick();

  const confirmDialog = mount.querySelector('.metro-confirm');
  assert.ok(confirmDialog, 'confirm dialog is mounted');
  const input = confirmDialog.querySelector('.metro-confirm__input');
  const deleteButton = confirmDialog.querySelectorAll('.metro-btn--danger').at(-1);
  assert.equal(deleteButton.disabled, true);

  // Wrong name keeps the button disabled and does not delete.
  input.value = 'Falsch';
  input.dispatchEvent({ type: 'input', target: input });
  assert.equal(deleteButton.disabled, true);
  deleteButton.dispatchEvent({ type: 'click', target: deleteButton });
  assert.deepEqual(calls, []);

  // Exact name enables the button and deletes on click.
  input.value = 'Tomatensuppe';
  input.dispatchEvent({ type: 'input', target: input });
  assert.equal(deleteButton.disabled, false);
  deleteButton.dispatchEvent({ type: 'click', target: deleteButton });
  await Promise.resolve();

  assert.deepEqual(calls, [['delete', 42]]);
  assert.equal(popup.isOpen, false);
});

// ---------------------------------------------------------------------------
// open() — happy path and load error (pinned so the stale guards below can
// never swallow a legitimate response or error)
// ---------------------------------------------------------------------------

test('open() fetches, populates and shows the dialog for the requested recipe', async () => {
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, {
    imageUrl: (id) => `/local/recipe-${id}.jpg`,
    updateRecipeMeta: async () => ({}),
    getRecipe: async () => createRecipe({ id: 7, name: 'Gulasch' }),
  });

  await popup.open(7);

  assert.equal(popup.isOpen, true);
  assert.equal(popup._els.titleEl.textContent, 'Gulasch');
  assert.equal(popup._currentRecipe.id, 7);
});

test('open() shows the accessible load error state when the detail fetch fails', async () => {
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, {
    imageUrl: (id) => `/local/recipe-${id}.jpg`,
    updateRecipeMeta: async () => ({}),
    getRecipe: async () => { throw new Error('Detail fehlgeschlagen'); },
  });

  await popup.open(9);

  assert.equal(popup.isOpen, true);
  assert.equal(popup._els.titleEl.textContent, 'Error');
  const alert = popup._els.ingredientsPanel.querySelector('.metro-error');
  assert.ok(alert, 'error state is rendered');
  assert.equal(alert.getAttribute('role'), 'alert');
  assert.match(alert.textContent, /Detail fehlgeschlagen/);
});

// ---------------------------------------------------------------------------
// open() — stale async protection: only the newest open request may populate
// or error; close and destroy invalidate in-flight requests
// ---------------------------------------------------------------------------

test('a slower earlier open() never overwrites the recipe of a newer open()', async () => {
  const { api, resolveDetail } = createDeferredDetailApi();
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, api);

  const openingA = popup.open('a');
  const openingB = popup.open('b');

  resolveDetail('b', createRecipe({ id: 'b', name: 'Neu' }));
  await openingB;
  await flush();
  assert.equal(popup._els.titleEl.textContent, 'Neu');

  resolveDetail('a', createRecipe({ id: 'a', name: 'Alt' }));
  await openingA;
  await flush();

  assert.equal(popup._els.titleEl.textContent, 'Neu');
  assert.equal(popup._currentRecipe.id, 'b');
});

test('a stale open() rejection never shows the error state over a newer open()', async () => {
  const { api, resolveDetail, rejectDetail } = createDeferredDetailApi();
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, api);

  const openingA = popup.open('a');
  const openingB = popup.open('b');

  resolveDetail('b', createRecipe({ id: 'b', name: 'Neu' }));
  await openingB;
  await flush();

  rejectDetail('a', new Error('zu langsam'));
  await openingA;
  await flush();

  assert.equal(popup._els.titleEl.textContent, 'Neu');
  assert.equal(popup._els.ingredientsPanel.querySelectorAll('.metro-error').length, 0);
});

test('close() invalidates in-flight open() requests', async () => {
  const { api, resolveDetail } = createDeferredDetailApi();
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, api);

  const openingA = popup.open('a');
  popup.close();
  resolveDetail('a', createRecipe({ id: 'a', name: 'Spät' }));
  await openingA;
  await flush();

  assert.equal(popup.isOpen, false);
  assert.equal(popup._els.titleEl.textContent, 'Loading recipe…');
  assert.equal(popup._currentRecipe, null);
});

test('destroy() invalidates in-flight open() requests without populating or throwing', async () => {
  const { api, resolveDetail } = createDeferredDetailApi();
  const mount = new FakeElement('main');
  const popup = new RecipePopup(mount, api);

  const openingA = popup.open('a');
  popup.destroy();
  resolveDetail('a', createRecipe({ id: 'a', name: 'Spät' }));
  await openingA;
  await flush();

  assert.equal(popup._els.titleEl.textContent, 'Loading recipe…');
  assert.equal(popup._currentRecipe, null);
  assert.equal(mount.querySelector('dialog'), null, 'dialog detached from the mount');
});
