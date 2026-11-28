import {
  findExistingIngredientNames,
  formatIngredientDescription,
  prepareShoppingIngredients,
} from '../services/recipe-shopping.js';

export function createShoppingCartIcon() {
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  icon.setAttribute('class', 'metro-shopping-cart-icon');
  icon.setAttribute('width', '1.25em');
  icon.setAttribute('height', '1.25em');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('focusable', 'false');

  const paths = [
    {
      d: 'M4 4H5.62563C6.193 4 6.47669 4 6.70214 4.12433C6.79511 4.17561 6.87933 4.24136 6.95162 4.31912C7.12692 4.50769 7.19573 4.7829 7.33333 5.33333L7.51493 6.05972C7.616 6.46402 7.66654 6.66617 7.74455 6.83576C8.01534 7.42449 8.5546 7.84553 9.19144 7.96546C9.37488 8 9.58326 8 10 8V8',
      lineJoin: null,
    },
    {
      d: 'M18 17H7.55091C7.40471 17 7.33162 17 7.27616 16.9938C6.68857 16.928 6.28605 16.3695 6.40945 15.7913C6.42109 15.7367 6.44421 15.6674 6.49044 15.5287V15.5287C6.54177 15.3747 6.56743 15.2977 6.59579 15.2298C6.88607 14.5342 7.54277 14.0608 8.29448 14.0054C8.3679 14 8.44906 14 8.61137 14H14',
      lineJoin: 'round',
    },
    {
      d: 'M14.5279 14H10.9743C9.75838 14 9.15042 14 8.68147 13.7246C8.48343 13.6083 8.30689 13.4588 8.15961 13.2825C7.81087 12.8652 7.71092 12.2655 7.51103 11.0662C7.30849 9.85093 7.20722 9.2433 7.44763 8.79324C7.54799 8.60536 7.68722 8.44101 7.85604 8.31113C8.26045 8 8.87646 8 10.1085 8H16.7639C18.2143 8 18.9395 8 19.2326 8.47427C19.5257 8.94854 19.2014 9.59717 18.5528 10.8944L18.1056 11.7889C17.5677 12.8647 17.2987 13.4026 16.8154 13.7013C16.3321 14 15.7307 14 14.5279 14Z',
      lineJoin: 'round',
    },
  ];

  paths.forEach(({ d, lineJoin }) => {
    const path = document.createElementNS(namespace, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1');
    path.setAttribute('stroke-linecap', 'round');
    if (lineJoin) path.setAttribute('stroke-linejoin', lineJoin);
    icon.appendChild(path);
  });

  [[17, 20], [9, 20]].forEach(([cx, cy]) => {
    const wheel = document.createElementNS(namespace, 'circle');
    wheel.setAttribute('cx', String(cx));
    wheel.setAttribute('cy', String(cy));
    wheel.setAttribute('r', '1');
    wheel.setAttribute('fill', 'currentColor');
    icon.appendChild(wheel);
  });

  return icon;
}

export class ShoppingDialog {
  constructor(mount, api, i18n, defaultEntityId = '') {
    this._mount = mount;
    this._api = api;
    this._i18n = i18n;
    this._defaultEntityId = defaultEntityId;
    this._generation = 0;
    this._loading = false;
    this._loadFailed = false;
    this._existingNames = new Set();
    this._sent = new Set();
    this._selected = new Set();
    this._build();
  }

  open(recipe, factor, opener) {
    this._recipe = recipe;
    this._opener = opener;
    this._generation += 1;
    this._existingNames.clear();
    this._loadFailed = false;
    this._sent.clear();
    this._selected.clear();
    this._ingredients = prepareShoppingIngredients(
      (recipe.recipeInstructions || []).flatMap(step => step.ingredients || []), factor, this._i18n.locale,
    );
    this._renderLists();
    this._dialog.showModal();
    this._select.value = this._api.getTodoLists().some(list => list.entityId === this._defaultEntityId && list.canCreate)
      ? this._defaultEntityId : '';
    this._select.disabled = false;
    this._loadItems();
  }

  close() {
    this._generation += 1;
    if (this._dialog.open) this._dialog.close();
  }

  destroy() {
    this.close();
    this._dialog.remove();
  }

  setI18n(i18n) {
    this._i18n = i18n;
    this._titleLabel.textContent = i18n.t('shopping.title');
    this._close.textContent = i18n.t('common.close');
    this._selectedButton.textContent = i18n.t('shopping.add_selected');
    this._allButton.textContent = i18n.t('shopping.add_all');
    this._renderLists();
  }

  _build() {
    const t = this._i18n.t;
    this._dialog = document.createElement('dialog');
    this._dialog.className = 'metro-dialog metro-shopping-dialog';
    this._title = document.createElement('h2');
    this._titleLabel = document.createElement('span');
    this._titleLabel.className = 'metro-shopping-dialog__title';
    this._titleLabel.textContent = t('shopping.title');
    this._title.append(createShoppingCartIcon(), this._titleLabel);
    this._select = document.createElement('select');
    this._select.setAttribute('aria-label', t('shopping.target_list'));
    this._select.addEventListener('change', () => {
      this._generation += 1;
      this._existingNames.clear();
      this._sent.clear();
      this._selected.clear();
      this._loadFailed = false;
      this._loadItems();
    });
    this._message = document.createElement('p');
    this._message.setAttribute('role', 'status');
    this._list = document.createElement('ul');
    this._list.className = 'metro-ingredient-list metro-shopping-dialog__list';
    this._selectedButton = this._button(t('shopping.add_selected'), () => this._transfer(false));
    this._allButton = this._button(t('shopping.add_all'), () => this._transfer(true));
    this._close = this._button(t('common.close'), () => this.close());
    this._footer = document.createElement('footer');
    this._footer.className = 'metro-shopping-dialog__footer';
    this._footer.append(this._selectedButton, this._allButton, this._close);
    this._dialog.append(this._title, this._select, this._message, this._list, this._footer);
    this._dialog.addEventListener('close', () => this._opener?.focus?.());
    this._mount.appendChild(this._dialog);
  }

  _button(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'metro-btn metro-btn--sm';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  _renderLists() {
    const lists = this._api.getTodoLists();
    const selectedEntity = this._select.value;
    this._select.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = this._i18n.t('shopping.choose_list');
    this._select.appendChild(placeholder);
    lists.forEach((list) => {
      const option = document.createElement('option');
      option.value = list.entityId;
      option.textContent = list.canCreate ? list.name : `${list.name} — ${this._i18n.t('shopping.read_only')}`;
      option.disabled = !list.canCreate;
      this._select.appendChild(option);
    });
    this._select.value = lists.some(list => list.entityId === selectedEntity && list.canCreate)
      ? selectedEntity : '';
    this._renderIngredients();
  }

  async _loadItems() {
    const generation = this._generation;
    const entityId = this._select.value;
    this._existingNames.clear();
    this._loading = false;
    this._loadFailed = false;
    this._renderIngredients();
    if (!entityId) {
      this._select.disabled = false;
      this._message.textContent = this._i18n.t('shopping.choose_list');
      return;
    }
    this._message.textContent = this._i18n.t('shopping.loading');
    this._loading = true;
    this._select.disabled = true;
    this._setButtonsDisabled(true);
    try {
      const items = await this._api.getTodoItems(entityId);
      if (generation !== this._generation || entityId !== this._select.value) return;
      this._existingNames = findExistingIngredientNames(this._ingredients, items);
      this._message.textContent = this._api.getTodoLists().find(list => list.entityId === entityId)?.canSetDescription
        ? '' : this._i18n.t('shopping.no_description_warning');
    } catch {
      if (generation !== this._generation) return;
      this._loadFailed = true;
      this._message.textContent = this._i18n.t('shopping.load_error');
    } finally {
      if (generation === this._generation) {
        this._loading = false;
        this._select.disabled = false;
      }
    }
    this._renderIngredients();
  }

  _renderIngredients() {
    this._list.innerHTML = '';
    this._ingredients.forEach((ingredient, index) => {
      const row = document.createElement('li');
      row.className = 'metro-ingredient-list__item';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'metro-checkbox';
      checkbox.checked = this._selected.has(index);
      const existing = this._existingNames.has(ingredient.name.trim().toLowerCase());
      if (existing) this._selected.delete(index);
      checkbox.disabled = existing || this._sent.has(index) || !this._select.value || this._loading || this._loadFailed;
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) this._selected.add(index);
        else this._selected.delete(index);
      });
      const detailsText = formatIngredientDescription(ingredient);
      const content = document.createElement('span');
      content.className = 'metro-shopping-dialog__ingredient';
      const name = document.createElement('span');
      name.className = 'metro-shopping-dialog__name';
      name.textContent = ingredient.name;
      content.appendChild(name);
      if (detailsText) {
        const details = document.createElement('span');
        details.className = 'metro-shopping-dialog__details';
        details.textContent = detailsText;
        content.appendChild(details);
      }
      checkbox.setAttribute('aria-label', [ingredient.name, detailsText].filter(Boolean).join(' '));
      row.append(checkbox, content);
      if (existing) {
        const badge = document.createElement('span');
        badge.textContent = this._i18n.t('shopping.already_listed');
        row.appendChild(badge);
      }
      this._list.appendChild(row);
    });
    const blocked = !this._select.value || this._loading || this._loadFailed;
    const eligible = this._ingredients.map((ingredient, index) =>
      !this._existingNames.has(ingredient.name.trim().toLowerCase()) && !this._sent.has(index));
    this._selectedButton.disabled = blocked || !eligible.some((isEligible, index) => isEligible && this._selected.has(index));
    this._allButton.disabled = blocked || !eligible.some(Boolean);
  }

  async _transfer(all) {
    const entityId = this._select.value;
    const list = this._api.getTodoLists().find(item => item.entityId === entityId);
    if (!list?.canCreate || this._loadFailed || this._loading) return;
    const generation = this._generation;
    const indices = this._ingredients.map((_, index) => index).filter(index =>
      !this._existingNames.has(this._ingredients[index].name.trim().toLowerCase())
      && !this._sent.has(index)
      && (all || this._selected.has(index)));
    if (!indices.length) return;
    this._setButtonsDisabled(true);
    this._select.disabled = true;
    let failures = 0;
    for (const index of indices) {
      try {
        await this._api.addTodoItem(entityId, this._ingredients[index], {
          includeDescription: list.canSetDescription,
        });
        if (generation !== this._generation) return;
        this._sent.add(index);
      } catch {
        failures += 1;
      }
    }
    if (generation !== this._generation) return;
    let refreshFailed = false;
    try {
      const items = await this._api.getTodoItems(entityId);
      if (generation !== this._generation) return;
      this._existingNames = findExistingIngredientNames(this._ingredients, items);
    } catch {
      this._loadFailed = true;
      refreshFailed = true;
    }
    this._message.textContent = refreshFailed
      ? this._i18n.t('shopping.load_error')
      : failures
        ? this._i18n.t('shopping.transfer_partial', { failed: failures })
        : this._i18n.t('shopping.transfer_success', { count: indices.length });
    this._select.disabled = false;
    this._renderIngredients();
  }

  _setButtonsDisabled(disabled) {
    this._selectedButton.disabled = disabled;
    this._allButton.disabled = disabled;
  }
}
