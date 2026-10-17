import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  assertCommandSucceeded,
  initializeHomeAssistantConfig,
  resetHomeAssistantInstance,
  seedRecipeBackup,
} from '../scripts/dev-ha.js';

async function withTempDirectory(run) {
  const root = await mkdtemp(join(tmpdir(), 'cookbook-dev-ha-'));
  try {
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('copies supported recipe folders while ignoring hidden helper folders', async () => {
  await withTempDirectory(async (root) => {
    const source = join(root, 'backup');
    const target = join(root, 'config', 'cookbook', 'recipes');
    await mkdir(join(source, '42'), { recursive: true });
    await writeFile(join(source, '42', 'recipe.json'), JSON.stringify({ id: '42', name: 'Soup' }));
    await writeFile(join(source, '42', 'image.jpg'), 'image-data');
    await mkdir(join(source, '.tmp_images'), { recursive: true });
    await writeFile(join(source, '.tmp_images', 'stray.jpg'), 'temporary');

    const result = await seedRecipeBackup(source, target);

    assert.deepEqual(result, { copied: 1, skipped: 1, alreadySeeded: false });
    assert.deepEqual(JSON.parse(await readFile(join(target, '42', 'recipe.json'), 'utf8')), {
      id: '42', name: 'Soup',
    });
    assert.equal(await readFile(join(target, '42', 'image.jpg'), 'utf8'), 'image-data');
    assert.deepEqual(await readdir(target), ['42']);
  });
});

test('does not overwrite or merge into an already seeded recipe store', async () => {
  await withTempDirectory(async (root) => {
    const source = join(root, 'backup');
    const target = join(root, 'config', 'cookbook', 'recipes');
    await mkdir(join(source, '99'), { recursive: true });
    await writeFile(join(source, '99', 'recipe.json'), JSON.stringify({ id: '99', name: 'New' }));
    await mkdir(join(target, '1'), { recursive: true });
    await writeFile(join(target, '1', 'recipe.json'), JSON.stringify({ id: '1', name: 'Keep' }));

    const result = await seedRecipeBackup(source, target);

    assert.deepEqual(result, { copied: 0, skipped: 0, alreadySeeded: true });
    assert.deepEqual(await readdir(target), ['1']);
    assert.equal(JSON.parse(await readFile(join(target, '1', 'recipe.json'), 'utf8')).name, 'Keep');
  });
});

test('rejects a backup with no usable cookbook recipes', async () => {
  await withTempDirectory(async (root) => {
    const source = join(root, 'backup');
    await mkdir(join(source, '.tmp_images'), { recursive: true });

    await assert.rejects(seedRecipeBackup(source, join(root, 'recipes')), /No valid numbered recipes/);
  });
});

test('creates test Home Assistant config and dashboard without overwriting local edits', async () => {
  await withTempDirectory(async (configRoot) => {
    await initializeHomeAssistantConfig(configRoot);
    const configPath = join(configRoot, 'configuration.yaml');
    const dashboardPath = join(configRoot, 'dashboards', 'cookbook-dev.yaml');

    assert.match(await readFile(configPath, 'utf8'), /cookbook-dev/);
    assert.match(await readFile(dashboardPath, 'utf8'), /custom:cookbook-card/);
    assert.match(await readFile(dashboardPath, 'utf8'), /todo-list/);

    await writeFile(configPath, 'user: local-edit\n');
    await initializeHomeAssistantConfig(configRoot);

    assert.equal(await readFile(configPath, 'utf8'), 'user: local-edit\n');
  });
});

test('Docker Compose confines Home Assistant to localhost and mounts the integration read-only', async () => {
  const compose = await readFile(new URL('../docker-compose.dev-ha.yaml', import.meta.url), 'utf8');
  assert.match(compose, /127\.0\.0\.1:8124:8123/);
  assert.match(compose, /custom_components\/cookbook:\/config\/custom_components\/cookbook:ro/);
  assert.match(compose, /\.dev\/ha\/config:\/config/);
  assert.doesNotMatch(compose, /network_mode:\s*host|privileged:\s*true/);
});

test('reports Docker Compose startup failure instead of printing the HA URL', () => {
  assert.throws(
    () => assertCommandSucceeded({ status: 1, error: undefined }, 'docker compose up'),
    /docker compose up failed with exit code 1/,
  );
});

test('stops Home Assistant before deleting its persistent config for a fresh onboarding', async () => {
  await withTempDirectory(async (root) => {
    const configRoot = join(root, 'ha', 'config');
    await mkdir(join(configRoot, '.storage'), { recursive: true });
    await writeFile(join(configRoot, '.storage', 'onboarding'), 'configured');
    let stopped = false;

    await resetHomeAssistantInstance(configRoot, async () => {
      assert.equal(await readFile(join(configRoot, '.storage', 'onboarding'), 'utf8'), 'configured');
      stopped = true;
    });

    assert.equal(stopped, true);
    await assert.rejects(readFile(join(configRoot, '.storage', 'onboarding')), { code: 'ENOENT' });
  });
});

test('preserves Home Assistant config if stopping the container fails', async () => {
  await withTempDirectory(async (root) => {
    const configRoot = join(root, 'ha', 'config');
    await mkdir(configRoot, { recursive: true });
    await writeFile(join(configRoot, 'keep.txt'), 'preserve');

    await assert.rejects(
      resetHomeAssistantInstance(configRoot, async () => { throw new Error('stop failed'); }),
      /stop failed/,
    );
    assert.equal(await readFile(join(configRoot, 'keep.txt'), 'utf8'), 'preserve');
  });
});
