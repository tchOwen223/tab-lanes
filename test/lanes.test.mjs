import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeChrome } from './fake-chrome.mjs';

const { classify, isIdleClaude, sortAll, sweepGroup, LANES } = await import('../lanes.js');

const groupOf = (state, tabId) => {
  const t = state.tabs.find((x) => x.id === tabId);
  return t.groupId === -1 ? null : state.groups.find((g) => g.id === t.groupId)?.title;
};

test('classify follows the first matching rule', () => {
  assert.equal(classify({ url: 'https://www.linkedin.com/jobs/view/1' }), 'Jobs');
  assert.equal(classify({ url: 'https://mail.google.com/mail/u/0/#inbox?compose=new' }), 'Jobs');
  assert.equal(classify({ url: 'https://mail.google.com/mail/u/0/#inbox' }), 'Life');
  assert.equal(classify({ url: 'https://github.com/someone/repo' }), 'Projects');
  assert.equal(classify({ url: 'https://example.org/', title: 'Band - Song (Official Music Video)' }), 'Life');
  assert.equal(classify({ url: 'chrome://extensions' }), null);
  assert.equal(classify({ url: 'https://example.org/' }), null);
});

test('isIdleClaude only matches the idle Claude group name', () => {
  assert.ok(isIdleClaude('✅ Claude'));
  assert.ok(isIdleClaude('  ✅Claude '));
  assert.ok(!isIdleClaude('Claude'));
  assert.ok(!isIdleClaude('Jobs'));
});

test('sortAll groups loose tabs, sweeps idle and untitled groups, keeps the rest', async () => {
  const { api, state } = fakeChrome({
    tabs: [
      { id: 1, url: 'https://www.seek.com.au/job/1', title: 'Analyst' },
      { id: 2, url: 'https://github.com/x/y', title: 'repo', groupId: 10 },  // idle Claude group
      { id: 3, url: 'https://example.org/', title: 'unknown', groupId: 10 }, // idle Claude group, no rule
      { id: 4, url: 'https://arxiv.org/abs/1', title: 'paper', groupId: 11 }, // active Claude group
      { id: 5, url: 'https://youtube.com/watch?v=1', title: 'talk', groupId: 12 }, // a group the user named
      { id: 6, url: 'https://claude.ai/new', title: 'chat', groupId: 13 },  // untitled group
      { id: 7, url: 'https://www.netflix.com/', title: 'show', pinned: true },
    ],
    groups: [
      { id: 10, title: '✅ Claude' },
      { id: 11, title: 'Claude' },
      { id: 12, title: 'Reading list' },
      { id: 13, title: '' },
    ],
  });
  globalThis.chrome = api;
  const stats = await sortAll();

  assert.equal(groupOf(state, 1), 'Jobs');
  assert.equal(groupOf(state, 2), 'Projects');
  assert.equal(groupOf(state, 3), null, 'a tab with no rule leaves the swept group');
  assert.equal(groupOf(state, 4), 'Claude', 'an active Claude group is not touched');
  assert.equal(groupOf(state, 5), 'Reading list', 'a user-named group is not touched');
  assert.equal(groupOf(state, 6), 'AI', 'an untitled group is swept by the button');
  assert.equal(groupOf(state, 7), null, 'pinned tabs stay put');
  assert.equal(stats.moved, 3);
  assert.deepEqual(stats.unmatched, ['unknown']);

  const jobs = state.groups.find((g) => g.title === 'Jobs');
  assert.equal(jobs.color, LANES.find((l) => l.name === 'Jobs').color);
  // Lane groups sit left of everything else, right after the pinned tab, in LANES order.
  const order = [...state.tabs].sort((a, b) => a.index - b.index).map((t) => t.id);
  assert.ok(order.indexOf(1) < order.indexOf(2) && order.indexOf(2) < order.indexOf(6));
});

test('sortAll reuses an existing lane group', async () => {
  const { api, state } = fakeChrome({
    tabs: [
      { id: 1, url: 'https://www.linkedin.com/feed', title: 'feed', groupId: 20 },
      { id: 2, url: 'https://www.indeed.com/viewjob', title: 'job' },
    ],
    groups: [{ id: 20, title: 'Jobs', color: 'blue' }],
  });
  globalThis.chrome = api;
  await sortAll();
  assert.equal(state.tabs.find((t) => t.id === 2).groupId, 20);
  assert.equal(state.groups.filter((g) => g.title === 'Jobs').length, 1);
});

test('sweepGroup folds an idle Claude group and ignores others', async () => {
  const { api, state } = fakeChrome({
    tabs: [
      { id: 1, url: 'https://huggingface.co/models', title: 'models', groupId: 30 },
      { id: 2, url: 'https://huggingface.co/papers', title: 'papers', groupId: 31 },
    ],
    groups: [{ id: 30, title: '✅ Claude' }, { id: 31, title: '' }],
  });
  globalThis.chrome = api;
  const a = await sweepGroup(30);
  const b = await sweepGroup(31);
  assert.equal(a.moved, 1);
  assert.equal(b.moved, 0, 'the automatic sweep never takes apart untitled groups');
  assert.equal(groupOf(state, 1), 'AI');
  assert.equal(groupOf(state, 2), '');
});
