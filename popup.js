const go = document.getElementById('go');
const out = document.getElementById('out');
const auto = document.getElementById('auto');

chrome.storage.local.get({ auto: true }).then((s) => { auto.checked = s.auto; });
auto.addEventListener('change', () => chrome.storage.local.set({ auto: auto.checked }));

go.addEventListener('click', async () => {
  go.disabled = true;
  out.textContent = 'Sorting…';
  const r = await chrome.runtime.sendMessage({ type: 'sortAll' });
  go.disabled = false;
  if (!r || r.error) { out.textContent = 'Error: ' + (r ? r.error : 'no reply'); return; }
  let text = `Moved ${r.moved} tab${r.moved === 1 ? '' : 's'} into lanes.`;
  if (r.unmatched.length) text += `\n${r.unmatched.length} matched no rule and stayed out:\n· ` + r.unmatched.slice(0, 8).join('\n· ');
  out.textContent = text;
});
