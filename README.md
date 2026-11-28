# Cookbook for Home Assistant

Cookbook is a local recipe manager for Home Assistant. It provides a custom
integration with built-in Lovelace cards for browsing, editing and importing
recipes, plus a weekly meal planner. Recipe data stays on the Home Assistant
host under `/config/cookbook/`.

## Features

- Search recipes by name, category, keywords and ingredients (ignoring case
  and accents) and filter by category and keyword
- View structured ingredients and preparation steps
- Add, edit, rate and delete recipes from the dashboard
- Import recipes from websites using schema.org JSON-LD and microdata
- Optional AI-assisted recipe import and ingredient-to-step regrouping through
  Home Assistant's `ai_task` integration
- Plan recipes and free-text meals in a shared weekly calendar
- Use a rotating random-recipe card for inspiration
- Store recipe data and meal plans locally on the Home Assistant instance

## Installation with HACS

Until this repository is included in the HACS default store, add it as a custom
repository:

1. In HACS, open **Integrations** and choose the three-dot menu.
2. Select **Custom repositories**.
3. Add `https://github.com/falconfs/ha-cookbook` with category **Integration**.
4. Find **Cookbook** in HACS and install it.
5. Restart Home Assistant.
6. Go to **Settings → Devices & services → Add integration**, search for
   **Cookbook**, and complete setup.

Restart Home Assistant after installing an update as well, so it serves the
new versioned card assets.

The integration serves and registers the Lovelace card modules automatically;
no separate card download or dashboard resource URL is needed. After setup, add
one or more of the card types below to a dashboard.

## Cards

Card surfaces, text, accents and category tile colors follow the active Home
Assistant theme, including light/dark mode and theme changes while the
dashboard is open. Optional theme colors fall back to neutral defaults when
Home Assistant does not provide them.

### Recipe collection

```yaml
type: custom:cookbook-card
language: auto
columns_mobile: 1
columns_tablet: 2
columns_desktop: 3
dialog_size: large
default_sort: date-desc
new_banner_days: 30
recipe_default_tab: ingredients
default_todo_entity: todo.shopping_list
```

The column settings control the number of recipe tiles per row for the rendered
card width. Defaults are `1`, `2`, and `3`. Mobile applies below `600px`, tablet
from `600px` through `1023px`, and desktop at `1024px` and wider.
`default_todo_entity` is optional and can also be selected in the visual card
editor. It preselects a Home Assistant to-do list in the recipe shopping dialog.
The dialog marks ingredients whose names match open to-do item titles (ignoring
case and surrounding whitespace) and skips those items. Ingredient names become
task titles; scaled amounts, units, and notes are stored in task descriptions
when the selected list supports descriptions. Otherwise, the dialog warns that
only ingredient names will be added. Users can transfer selected ingredients
or all eligible ingredients.

In the Ingredients tab, each ingredient has a checkbox to mark it as available
at home. The state is shared with the ingredient checkboxes in the Steps tab,
survives serving changes and is cleared when the recipe is marked as cooked.
Checked ingredients are not offered in the shopping dialog.

To send ingredients to Bring!, set up Home Assistant's official Bring!
integration with the account email and password (accounts created with Apple,
Google or Facebook sign-in must set a Bring! password first). Its shopping
lists appear as `todo` entities and can be selected in the shopping dialog.
The card never talks to Bring! directly; Bring! has no public shopping-list
API, and its recipe importer cannot transfer a selected subset of ingredients.

Recipes with a positive whole-number yield show a serving calculator; recipes
without a usable yield hide it. Ingredient amounts use the decimal separator of
the card language (`1,5` in German, `1.5` in English). Scaled amounts are
rounded to kitchen-friendly values: grams and millilitres to whole numbers
(steps of 5 from 10, steps of 10 from 100), count-like amounts to common
fractions such as `¼`, `½` or `¾`, and other amounts to two significant digits.
Approximate amounts (`ca. 2`) and ranges are scaled; free text such as
`nach Geschmack` stays unchanged.

In the recipe popup, **Cooked today** stores today's date as the last-cooked
date. Tapping it again in the same popup undoes the marking and restores the
previous date and the checked steps. Tapping the active star clears the rating.

#### Adding and editing recipes

The recipe editor has a form view and a JSON view. When you add a recipe, the
JSON view starts empty. **Clear** empties the JSON text (and asks first if you
changed it); **Paste from clipboard** reads recipe JSON, validates it and opens
the form so you can review the values before saving. Browsers only allow
clipboard access over HTTPS or `localhost`; on a plain-HTTP dashboard the
editor shows a paste field instead. In edit mode a paste keeps the recipe id,
rating and last-cooked date. Servings must be empty or a positive whole number.
Closing the editor with unsaved changes asks for confirmation.

### Weekly meal planner

```yaml
type: custom:cookbook-weekly-calendar
language: auto
title: Meal plan
week_start: monday
show_images: true
layout: normal
desktop_layout: vertical
show_dates: true
collapse_past_days: false
initial_week: current
refresh_ms: 3600000
```

Meal slots and entries are shared between calendar cards and stored in
`/config/cookbook/meal_plan.json`.

### Random recipe

```yaml
type: custom:cookbook-random-card
language: auto
duration: 4h
category: Main course
tags:
  - quick
  - vegetarian
dialog_size: large
```

`duration` accepts values such as `1h 30min`, `HH:MM:SS`, or an object with
`days`, `hours`, `minutes` and `seconds`. Missing or invalid values use the
`4h` default. Filters are optional and all configured filters must match. Use
`category: "*"` for recipes without a category.

## Languages

The cards support English and German. With `language: auto` (the default), the
UI follows the Home Assistant user's language. Set `language: en` or
`language: de` on a card to override it. Unsupported languages fall back to
English.

### Adding a language

1. Add `frontend/i18n/locales/<language>.js` and register it in
   `frontend/i18n/locales/index.js`.
2. Add the matching Home Assistant translation file at
   `custom_components/cookbook/translations/<language>.json`.
3. Run `npm test` (the locale parity test checks keys and placeholders) and
   Hassfest to verify the integration translation file.

## AI-assisted features

AI features use Home Assistant's `ai_task.generate_data` service. Configure an
AI Task integration in Home Assistant first. The card can use the preferred AI
Task entity automatically; an optional `ai_task_entity` card setting can
select a specific entity. The entity must support **Generate data**; the card
editor only suggests such entities, and an unsupported entity produces an error
that names it. No provider credentials are stored in the dashboard
configuration.

The AI import extracts the name, description, category, keywords, servings,
image URL, preparation, cooking and total time (ISO 8601 durations) and the
steps with structured ingredients. If the AI returns no image, the page's
`og:image` is used. AI regrouping must return the same number of steps as the
recipe; otherwise the result is rejected and the recipe stays unchanged.

The native URL import resolves schema.org image references (`{"@id": ...}`)
and splits amounts written without a space, such as `100g` or `1.5kg`.

## Development

### Docker-based Home Assistant test instance

Run the real integration and Lovelace cards in an isolated Home Assistant
Container. Docker Compose is required; HACS is not. The integration source is
mounted read-only from this checkout, while Home Assistant configuration,
onboarding, to-do items, and writable recipe copies stay in the ignored
`.dev/ha/config/` directory. The container is published on localhost port
`8124` only and does not use host networking or privileged mode. The default
image uses Home Assistant's Docker Hub alias because GHCR access is denied in
some Docker environments. Set `HA_IMAGE` to the upstream-preferred GHCR image
when that registry is available.

On the first start, pass the path to the exported Cookbook recipe folders. The
helper copies valid numeric recipe folders (including images) into the test
configuration once; hidden helper folders and invalid recipe folders are
skipped. It never writes to the backup, merges into an existing test recipe
store, or overwrites existing Home Assistant configuration files.

```bash
npm run dev:ha -- --recipes "/path/to/cookbook/recipes"
```

Open `http://localhost:8124` and complete Home Assistant onboarding. Then add
**Cookbook** from **Settings → Devices & services → Add integration**, and add
the **Local to-do** integration with a list named **Shopping List**. The
preconfigured **Cookbook Dev** dashboard includes the recipe card, weekly
calendar, and to-do list. This one-time UI setup is saved under `.dev/ha/config`
and is reused on later starts; the integration is loaded automatically by Home
Assistant after it has been configured.

Open `http://localhost:8124/cookbook-dev/recipes` to visually test the cards
with the copied recipes. In the card picker they are named **Cookbook**,
**Cookbook Zufallsrezept**, and **Cookbook Wochenplan**. If the to-do card says
“Entity not found”, create a local list whose entity ID is `todo.shopping_list`.

Subsequent start and lifecycle commands:

```bash
npm run dev:ha
npm run dev:ha:status
npm run dev:ha:logs
npm run dev:ha:stop
npm run dev:ha:reset
```

Stopping does not remove test data. To intentionally discard the local HA
instance and repeat onboarding, run `npm run dev:ha:reset`. This stops the
container and deletes `.dev/ha/config/`, including onboarding, test recipes,
integration setup, and to-do state. The next start must seed recipes again with
`--recipes /path/to/cookbook/recipes`. This command does not touch the source
backup. Set `HA_IMAGE` to override the
default `homeassistant/home-assistant:stable` image, or `TZ` to change
the container timezone. After Python integration changes, restart the
container; frontend changes can be tested by reloading the browser.

See [AGENTS.md](AGENTS.md#docker-home-assistant-test-workflow) for the concise
agent workflow and safety constraints.

```bash
npm ci
npm test
npm run typecheck
python3 -m pytest tests/integration -q
```

To run the local browser preview, provide a directory containing exported v6
recipe folders:

```bash
COOKBOOK_RECIPES_DIR=/path/to/recipes-export npm run dev
```

The preview server defaults to `../../recipes-export` if the variable is not
set. The recipe validator accepts an explicit directory as well:

```bash
npm run validate -- /path/to/recipes-export
```

The card is plain JavaScript and does not require a bundling step. TypeScript
and Zod are used only for recipe-schema validation tooling.

## Documentation

- [Architecture](ARCHITECTURE.md)
- [Recipe schema](RECIPE_SCHEMA.md)
- [Deployment and release notes](DEPLOYMENT.md)
- [MIT License](LICENSE)
- [Third-party notices](THIRD_PARTY_LICENSES.md)

## Support

Please report bugs and feature requests in the
[GitHub issue tracker](https://github.com/falconfs/ha-cookbook/issues).
