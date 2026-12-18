import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBatchName } from '../src/js/batch-rename.js';
import { pastePaths } from '../src/js/clipboard.js';
import { escapeHtml, fileIcon, formatDate, formatSize, isPreviewable } from '../src/js/format.js';
import { makeTab, restoreTabs, saveTabs } from '../src/js/tab-state.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

test('formats sizes and invalid timestamps without throwing', () => {
  assert.equal(formatSize(0), '0 B');
  assert.equal(formatSize(1024), '1.0 KB');
  assert.equal(formatSize(Number.NaN), '—');
  assert.equal(formatDate(0), '—');
  assert.notEqual(formatDate(1_700_000_000), '—');
});

test('escapes text and identifies supported file previews', () => {
  assert.equal(escapeHtml(`<x attr="'">&`), '&lt;x attr=&quot;&#39;&quot;&gt;&amp;');
  assert.equal(fileIcon({ is_dir: true, is_symlink: false }), '📁');
  assert.equal(isPreviewable({ is_dir: false, is_symlink: false, extension: 'png' }), true);
  assert.equal(isPreviewable({ is_dir: false, is_symlink: false, extension: 'exe' }), false);
});

test('persists and restores independent tab histories', () => {
  globalThis.localStorage = memoryStorage();
  const first = makeTab('/home/user');
  first.history.push('/home/user/Documents');
  first.path = '/home/user/Documents';
  first.historyIndex = 1;
  const second = makeTab('/tmp');
  second.history.push('/tmp/child');
  second.historyIndex = 0;
  saveTabs([first, second], second.id);
  const restored = restoreTabs('/fallback');
  assert.equal(restored.tabs.length, 2);
  assert.equal(restored.tabs[0].history[1], '/home/user/Documents');
  assert.equal(restored.tabs[0].historyIndex, 1);
  assert.equal(restored.tabs[1].path, '/tmp');
  assert.equal(restored.tabs[1].historyIndex, 0);
  assert.equal(restored.activeTabId, restored.tabs[1].id);
  delete globalThis.localStorage;
});

test('restores a valid active tab when the saved index is malformed', () => {
  globalThis.localStorage = memoryStorage();
  for (const activeIndex of [-1, 0.5]) {
    localStorage.setItem('filesea.session.v2', JSON.stringify({
      activeIndex,
      tabs: [{ path: '/first' }, { path: '/second' }],
    }));
    const restored = restoreTabs('/fallback');
    assert.equal(restored.activeTabId, restored.tabs[0].id);
  }
  delete globalThis.localStorage;
});

test('preserves the active tab index when invalid saved tabs are filtered out', () => {
  globalThis.localStorage = memoryStorage();
  localStorage.setItem('filesea.session.v2', JSON.stringify({
    activeIndex: 1,
    tabs: [{ path: 42 }, { path: '/first' }, { path: '/second' }],
  }));
  const restored = restoreTabs('/fallback');
  assert.equal(restored.tabs[0].path, '/first');
  assert.equal(restored.activeTabId, restored.tabs[0].id);
  delete globalThis.localStorage;
});

test('keeps restored tab history aligned with its current path after invalid entries', () => {
  globalThis.localStorage = memoryStorage();
  localStorage.setItem('filesea.session.v2', JSON.stringify({
    activeIndex: 0,
    tabs: [{
      path: '/current',
      history: ['/first', null, '/second'],
      historyIndex: 1,
    }],
  }));
  const restored = restoreTabs('/fallback');
  const [tab] = restored.tabs;
  assert.equal(tab.history[tab.historyIndex], tab.path);
  assert.equal(tab.path, '/current');
  delete globalThis.localStorage;
});

test('computes batch rename previews preserving extensions and numbering', () => {
  const entry = { name: 'foto vacaciones.jpg', is_dir: false };
  const renamed = computeBatchName(entry, 0, 12, {
    find: ' ',
    replace: '-',
    prefix: '2026-',
    suffix: '-ok',
    numbering: true,
  });
  assert.equal(renamed, '2026-foto-vacaciones-ok-01.jpg');

  const folder = { name: 'Proyecto', is_dir: true };
  assert.equal(
    computeBatchName(folder, 1, 2, { find: '^Pro', replace: 'App', useRegex: true }),
    'Appyecto',
  );
});

test('keeps failed cut paths available after a partial paste', async () => {
  const calls = [];
  const result = await pastePaths(
    ['/source/first.txt', '/source/locked.txt', '/source/nested'],
    'cut',
    '/destination',
    async (command, args) => {
      calls.push({ command, args });
      if (args.src.endsWith('locked.txt')) throw new Error('Permission denied');
    },
  );

  assert.equal(result.success, 2);
  assert.deepEqual(result.remaining, ['/source/locked.txt']);
  assert.deepEqual(result.errors, [
    { path: '/source/locked.txt', reason: 'Permission denied' },
  ]);
  assert.equal(calls.length, 3);
});

test('retains a cut path rejected for pasting into itself', async () => {
  const result = await pastePaths(
    ['/source'],
    'cut',
    '/source/child',
    async () => assert.fail('must not attempt the move'),
  );

  assert.equal(result.success, 0);
  assert.deepEqual(result.remaining, ['/source']);
  assert.deepEqual(result.errors, [
    { path: '/source', reason: 'no se puede pegar dentro de sí mismo' },
  ]);
});
