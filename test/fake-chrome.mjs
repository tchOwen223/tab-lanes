// A small in-memory stand-in for the parts of the chrome.tabs / chrome.tabGroups / chrome.windows API
// that lanes.js uses. Enough to test sorting without a browser.
export function fakeChrome({ windows = [1], tabs = [], groups = [] } = {}) {
  let nextGroup = 1000;
  const state = {
    windows: windows.map((id) => ({ id, type: 'normal' })),
    // Chrome keeps pinned tabs first.
    tabs: [...tabs].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
      .map((t, i) => ({ id: t.id ?? i + 1, windowId: t.windowId ?? 1, groupId: -1, pinned: false, ...t, index: i })),
    groups: groups.map((g) => ({ collapsed: false, color: 'grey', windowId: 1, ...g })),
  };
  const byWindow = (w) => state.tabs.filter((t) => t.windowId === w);

  const api = {
    windows: { getAll: async () => state.windows },
    tabs: {
      async query(q = {}) {
        return state.tabs.filter((t) =>
          (q.windowId === undefined || t.windowId === q.windowId) &&
          (q.groupId === undefined || t.groupId === q.groupId) &&
          (q.pinned === undefined || t.pinned === q.pinned));
      },
      async group({ groupId, tabIds, createProperties }) {
        let gid = groupId;
        if (gid === undefined) {
          gid = nextGroup++;
          const windowId = createProperties?.windowId ?? state.tabs.find((t) => t.id === tabIds[0]).windowId;
          state.groups.push({ id: gid, title: '', color: 'grey', collapsed: false, windowId });
        }
        for (const id of tabIds) state.tabs.find((t) => t.id === id).groupId = gid;
        return gid;
      },
      async ungroup(ids) {
        for (const id of [].concat(ids)) state.tabs.find((t) => t.id === id).groupId = -1;
      },
    },
    tabGroups: {
      async query(q = {}) {
        // Chrome drops a group once its last tab leaves it.
        state.groups = state.groups.filter((g) => state.tabs.some((t) => t.groupId === g.id));
        return state.groups.filter((g) => q.windowId === undefined || g.windowId === q.windowId);
      },
      async get(id) {
        const g = state.groups.find((x) => x.id === id);
        if (!g) throw new Error('No group with id: ' + id);
        return g;
      },
      async update(id, props) { Object.assign(state.groups.find((g) => g.id === id), props); },
      async move(id, { index }) {
        const g = state.groups.find((x) => x.id === id);
        const members = byWindow(g.windowId).filter((t) => t.groupId === id);
        const rest = byWindow(g.windowId).filter((t) => t.groupId !== id).sort((a, b) => a.index - b.index);
        rest.splice(index, 0, ...members);
        rest.forEach((t, i) => { t.index = i; });
      },
    },
  };
  return { api, state };
}
