# Tab Lanes

A small Chrome extension (Manifest V3) that sorts your tabs into named, coloured tab groups ("lanes") with one click, using URL and title rules you write yourself.

It also tidies up after Claude in Chrome (Anthropic's browser agent extension): the agent leaves a tab group called "✅ Claude" when it finishes. Tab Lanes folds those idle groups into your lanes after 30 minutes, so agent tabs stop piling up.

## What it does

- **Sort tabs** (toolbar button): every loose tab, every untitled group and every idle "✅ Claude" group in every normal window is sorted into lane groups. Lane groups are created if missing, named, coloured, and lined up left to right after pinned tabs.
- **Auto-fold** (on by default, can be switched off in the popup): an idle "✅ Claude" group is folded into the lanes 30 minutes after it first appears.
- Tabs that match no rule are left alone (or leave the group being taken apart). The popup lists them so you can add a rule.

It never touches pinned tabs, an active "Claude" group, your lane groups, or any group you named yourself. It does not close tabs, read page content, or make network requests. Permissions: `tabs`, `tabGroups`, `storage`, `alarms`.

## Install

1. Clone or download this repo.
2. Open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked** and pick the folder.
3. Pin Tab Lanes from the puzzle icon, click it, then **Sort tabs**.

## Make it yours

Lanes and rules live at the top of [`lanes.js`](lanes.js):

```js
export const LANES = [
  { name: 'Jobs', color: 'blue' },
  { name: 'Projects', color: 'orange' },
  // ...
];

export const RULES = [
  { lane: 'Jobs', url: /seek\.com|linkedin\.com|greenhouse\.io/i },
  { lane: 'Life', title: /official music video/i },
  // first match wins, top to bottom
];
```

After editing, press **Reload** on the extension's card in `chrome://extensions`. The idle time is `idleHours` in `background.js`.

## Tests

The sorting logic is tested against an in-memory fake of the Chrome tabs API:

```sh
npm test   # node --test, Node 18+
```

## Limits

- Rules are code, not a settings page: you edit `lanes.js` and reload.
- Chrome tab groups belong to one window, so each window gets its own set of lane groups.
- Idle detection relies on the group name Claude in Chrome uses today ("✅ Claude"). If that changes, update `IDLE_CLAUDE` in `lanes.js`.
- Tested with Chromium; not published on the Chrome Web Store.

## License

MIT
