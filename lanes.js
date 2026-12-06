// Tab Lanes: the lane list, the sorting rules and the sorting logic.
// Edit LANES or RULES, then press Reload for the extension on chrome://extensions.

// Lane groups, left to right. Colours are Chrome's tab group colours:
// grey, blue, red, yellow, green, pink, purple, cyan, orange.
export const LANES = [
  { name: 'Jobs', color: 'blue' },
  { name: 'Projects', color: 'orange' },
  { name: 'Startup', color: 'purple' },
  { name: 'Learning', color: 'green' },
  { name: 'AI', color: 'yellow' },
  { name: 'Life', color: 'pink' },
];
const LANE_NAMES = new Set(LANES.map((l) => l.name));

// Checked top to bottom; the first match wins. A rule matches on the tab title, the URL, or both.
// A tab that matches nothing stays where it is (or leaves a group the sorter takes apart).
// These are examples: replace them with your own sites.
export const RULES = [
  { lane: 'Jobs', url: /mail\.google\.com\/.*compose=/i },
  { lane: 'Jobs', url: /seek\.com|linkedin\.com|greenhouse\.io|lever\.co|myworkdayjobs\.com|smartrecruiters\.com|ashbyhq\.com|indeed\.com|glassdoor\./i },
  { lane: 'Projects', url: /github\.com|gitlab\.com|vercel\.com|netlify\.com|figma\.com|canva\.com/i },
  { lane: 'Startup', url: /ycombinator\.com|startupschool\.org|appstoreconnect\.apple\.com|testflight\.apple\.com|supabase\.com/i },
  { lane: 'Life', title: /official music video/i },
  { lane: 'Learning', url: /youtube\.com|youtu\.be|arxiv\.org|coursera\.org|edx\.org|medium\.com|substack\.com|wikipedia\.org/i },
  { lane: 'AI', url: /chatgpt\.com|gemini\.google\.com|claude\.ai|perplexity\.ai|huggingface\.co/i },
  { lane: 'Life', url: /mail\.google\.com|calendar\.google\.com|web\.whatsapp\.com|open\.spotify\.com|netflix\.com|amazon\./i },
];

// Claude in Chrome names its tab group "Claude" while an agent works and "✅ Claude" once it is idle.
const IDLE_CLAUDE = /^✅\s*Claude\b/;

export function isIdleClaude(title) {
  return IDLE_CLAUDE.test((title || '').trim());
}

export function classify(tab) {
  const url = tab.url || tab.pendingUrl || '';
  if (/^(chrome|chrome-extension|devtools|about|edge):/i.test(url)) return null;
  for (const r of RULES) {
    if (r.title && r.title.test(tab.title || '')) return r.lane;
    if (r.url && r.url.test(url)) return r.lane;
  }
  return null;
}

// Groups the sorter may take apart: idle Claude groups always; untitled groups only when you press the button.
// Active "Claude" groups, lane groups and groups you named yourself are never touched.
function sweepable(title, manual) {
  const t = (title || '').trim();
  if (LANE_NAMES.has(t)) return false;
  if (isIdleClaude(t)) return true;
  return manual && t === '';
}

async function laneGroupId(windowId, lane, cache) {
  if (cache.has(lane)) return cache.get(lane);
  const existing = (await chrome.tabGroups.query({ windowId })).find((g) => g.title === lane);
  const id = existing ? existing.id : null;
  cache.set(lane, id);
  return id;
}

// Put the given tabs (all in one window) into lane groups; tabs with no lane leave a swept group.
async function placeTabs(tabs, windowId, stats) {
  const cache = new Map();
  const buckets = new Map();
  const loose = [];
  for (const tab of tabs) {
    const lane = classify(tab);
    if (!lane) {
      if (tab.groupId !== -1) loose.push(tab.id);
      stats.unmatched.push(tab.title || tab.url);
      continue;
    }
    if (!buckets.has(lane)) buckets.set(lane, []);
    buckets.get(lane).push(tab.id);
  }
  for (const [lane, ids] of buckets) {
    let gid = await laneGroupId(windowId, lane, cache);
    if (gid !== null) {
      await chrome.tabs.group({ groupId: gid, tabIds: ids });
    } else {
      gid = await chrome.tabs.group({ tabIds: ids, createProperties: { windowId } });
      const def = LANES.find((l) => l.name === lane);
      await chrome.tabGroups.update(gid, { title: lane, color: def.color, collapsed: false });
      cache.set(lane, gid);
    }
    stats.moved += ids.length;
  }
  if (loose.length) await chrome.tabs.ungroup(loose);
}

// Lane groups go to the left, in LANES order, after any pinned tabs.
async function orderGroups(windowId) {
  const groups = await chrome.tabGroups.query({ windowId });
  const pinned = (await chrome.tabs.query({ windowId, pinned: true })).length;
  for (const lane of [...LANES].reverse()) {
    const g = groups.find((x) => x.title === lane.name);
    if (g) await chrome.tabGroups.move(g.id, { index: pinned });
  }
}

// The button: sort every loose tab and every tab in a sweepable group, in every normal window.
export async function sortAll() {
  const stats = { moved: 0, unmatched: [] };
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  for (const w of windows) {
    const groups = await chrome.tabGroups.query({ windowId: w.id });
    const sweep = new Set(groups.filter((g) => sweepable(g.title, true)).map((g) => g.id));
    const tabs = (await chrome.tabs.query({ windowId: w.id })).filter(
      (t) => !t.pinned && (t.groupId === -1 || sweep.has(t.groupId)),
    );
    await placeTabs(tabs, w.id, stats);
    await orderGroups(w.id);
  }
  return stats;
}

// Automatic: fold one idle Claude group into the lane groups.
export async function sweepGroup(groupId) {
  const stats = { moved: 0, unmatched: [] };
  const g = await chrome.tabGroups.get(groupId).catch(() => null);
  if (!g || !sweepable(g.title, false)) return stats;
  const tabs = (await chrome.tabs.query({ groupId })).filter((t) => !t.pinned);
  await placeTabs(tabs, g.windowId, stats);
  await orderGroups(g.windowId);
  return stats;
}
