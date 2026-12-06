import { sortAll, sweepGroup, isIdleClaude } from './lanes.js';

const DEFAULTS = { auto: true, idleHours: 0.5 };

async function settings() {
  return { ...DEFAULTS, ...(await chrome.storage.local.get(['auto', 'idleHours'])) };
}

// One check at a time: moving tabs fires onUpdated again.
let busy = null;
function checkIdleGroups() {
  if (!busy) busy = runCheck().finally(() => { busy = null; });
  return busy;
}

// idleSince: { [groupId]: time the group was first seen as "✅ Claude" }
async function runCheck() {
  const { auto, idleHours } = await settings();
  const { idleSince = {} } = await chrome.storage.session.get('idleSince');
  const groups = await chrome.tabGroups.query({});
  const now = Date.now();
  const next = {};
  for (const g of groups) {
    if (!isIdleClaude(g.title)) continue;
    next[g.id] = idleSince[g.id] || now;
  }
  if (auto) {
    for (const [id, since] of Object.entries(next)) {
      if (now - since >= idleHours * 3600 * 1000) {
        await sweepGroup(Number(id));
        delete next[id];
      }
    }
  }
  await chrome.storage.session.set({ idleSince: next });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('idle-claude', { periodInMinutes: 5 });
  checkIdleGroups();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create('idle-claude', { periodInMinutes: 5 });
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'idle-claude') checkIdleGroups();
});
chrome.tabGroups.onUpdated.addListener(() => checkIdleGroups());

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === 'sortAll') {
    sortAll().then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  return false;
});

// For tests and the console.
globalThis.tabLanes = { sortAll, sweepGroup, checkIdleGroups };
