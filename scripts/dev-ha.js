import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readdir, readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const composeFile = join(projectRoot, 'docker-compose.dev-ha.yaml');
const localConfigRoot = join(projectRoot, '.dev', 'ha', 'config');
const recipeStorePath = join(localConfigRoot, 'cookbook', 'recipes');
const DEFAULT_DASHBOARD = `title: Cookbook Dev
views:
  - title: Recipes
    path: recipes
    icon: mdi:book-open-page-variant
    cards:
      - type: custom:cookbook-card
        default_todo_entity: todo.shopping_list
      - type: custom:cookbook-weekly-calendar
      - type: todo-list
        entity: todo.shopping_list
        title: Shopping list
`;
const DEFAULT_CONFIGURATION = `default_config:

lovelace:
  dashboards:
    cookbook-dev:
      mode: yaml
      title: Cookbook Dev
      icon: mdi:book-open-page-variant
      show_in_sidebar: true
      filename: dashboards/cookbook-dev.yaml
`;

export async function seedRecipeBackup(sourceRoot, targetRoot) {
  const source = resolve(sourceRoot);
  const target = resolve(targetRoot);
  if (source === target || source.startsWith(`${target}/`) || target.startsWith(`${source}/`)) {
    throw new Error('The backup and test recipe paths must be separate directories.');
  }

  const sourceInfo = await stat(source).catch(() => null);
  if (!sourceInfo?.isDirectory()) {
    throw new Error(`Recipe backup directory does not exist: ${source}`);
  }

  const existing = await readdir(target).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (existing?.length) return { copied: 0, skipped: 0, alreadySeeded: true };

  const entries = await readdir(source, { withFileTypes: true });
  const candidates = [];
  let skipped = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (!/^\d+$/.test(entry.name)) {
      skipped += 1;
      continue;
    }

    const recipePath = join(source, entry.name, 'recipe.json');
    try {
      const recipe = JSON.parse(await readFile(recipePath, 'utf8'));
      if (String(recipe.id) !== entry.name || typeof recipe.name !== 'string' || !recipe.name.trim()) {
        skipped += 1;
        continue;
      }
      candidates.push({ id: entry.name, directory: join(source, entry.name) });
    } catch {
      skipped += 1;
    }
  }

  if (!candidates.length) {
    throw new Error(`No valid numbered recipes were found in backup: ${source}`);
  }

  const staging = join(dirname(target), `.recipes-seed-${process.pid}-${Date.now()}`);
  await mkdir(staging, { recursive: true });
  try {
    for (const recipe of candidates) {
      const destination = join(staging, recipe.id);
      await mkdir(destination);
      const files = await readdir(recipe.directory, { withFileTypes: true });
      for (const file of files) {
        if (file.isFile()) {
          await copyFile(join(recipe.directory, file.name), join(destination, file.name));
        }
      }
    }

    await mkdir(dirname(target), { recursive: true });
    if (existing) await rmdir(target);
    await rename(staging, target);
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }

  return { copied: candidates.length, skipped, alreadySeeded: false };
}

export async function initializeHomeAssistantConfig(configRoot) {
  const root = resolve(configRoot);
  const dashboardPath = join(root, 'dashboards', 'cookbook-dev.yaml');
  const configurationPath = join(root, 'configuration.yaml');
  await mkdir(join(root, 'dashboards'), { recursive: true });

  const created = [];
  if (!(await exists(configurationPath))) {
    await writeFile(configurationPath, DEFAULT_CONFIGURATION, { flag: 'wx' });
    created.push('configuration.yaml');
  }
  if (!(await exists(dashboardPath))) {
    await writeFile(dashboardPath, DEFAULT_DASHBOARD, { flag: 'wx' });
    created.push('dashboards/cookbook-dev.yaml');
  }
  return created;
}

export async function resetHomeAssistantInstance(configRoot, stopContainer) {
  await stopContainer();
  await rm(resolve(configRoot), { recursive: true, force: true });
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function start(args) {
  const sourceIndex = args.indexOf('--recipes');
  const sourceRoot = sourceIndex >= 0 ? args[sourceIndex + 1] : process.env.COOKBOOK_BACKUP_RECIPES;
  if (sourceIndex >= 0 && !sourceRoot) {
    throw new Error('Pass a recipe directory after --recipes.');
  }

  if (sourceRoot) {
    const result = await seedRecipeBackup(sourceRoot, recipeStorePath);
    if (result.alreadySeeded) {
      console.log('Existing test recipes found; leaving them unchanged.');
    } else {
      console.log(`Copied ${result.copied} recipes; skipped ${result.skipped} unsupported entries.`);
    }
  } else if (!(await exists(recipeStorePath))) {
    throw new Error('First start requires --recipes /path/to/backup/recipes.');
  }

  const created = await initializeHomeAssistantConfig(localConfigRoot);
  if (created.length) console.log(`Created local Home Assistant config: ${created.join(', ')}`);
  runCompose(['up', '-d']);
  console.log('Home Assistant: http://localhost:8124');
}

function runCompose(args) {
  const result = spawnSync('docker', ['compose', '-f', composeFile, ...args], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: process.env,
  });
  assertCommandSucceeded(result, `docker compose ${args.join(' ')}`);
}

export function assertCommandSucceeded(result, command) {
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${command} failed with exit code ${result.status ?? 'unknown'}.`);
  }
}

async function main() {
  const [command = 'start', ...args] = process.argv.slice(2);
  if (command === 'start') return start(args);
  if (command === 'stop') return runCompose(['down']);
  if (command === 'reset') {
    await resetHomeAssistantInstance(localConfigRoot, () => runCompose(['down']));
    console.log('Home Assistant test config and data removed. Start again with --recipes to seed recipes and redo onboarding.');
    return;
  }
  if (command === 'logs') return runCompose(['logs', '-f']);
  if (command === 'status') return runCompose(['ps']);
  throw new Error(`Unknown command "${command}". Use start, stop, reset, logs, or status.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Cookbook HA test environment: ${error.message}`);
    process.exitCode = 1;
  });
}
