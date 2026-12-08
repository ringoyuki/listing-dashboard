(() => {
  'use strict';
  const KEY = 'ry132_panel_hidden_v1';
  const ATTRIBUTE = 'data-ry132-panel-hidden';

  if (typeof document === 'undefined') {
    // Independent of the API request queue: toolbar clicks never wait for generation.
    let queue = Promise.resolve();
    async function showState(hidden) {
      await chrome.action.setBadgeBackgroundColor({color: '#64748b'});
      await chrome.action.setBadgeText({text: hidden ? 'OFF' : ''});
      await chrome.action.setTitle({title: hidden
        ? '出品管理132：非表示（クリックで表示）'
        : '出品管理132：表示中（クリックで非表示）'});
    }
    function enqueue(task) {
      queue = queue.then(task).catch(async () => {
        await chrome.action.setBadgeText({text: '!'});
        await chrome.action.setTitle({title: '出品管理132：表示設定を保存できませんでした。もう一度押してください。'});
      }).catch(() => {});
    }
    async function restore() {
      const stored = await chrome.storage.local.get(KEY);
      await showState(stored[KEY] === true);
    }
    chrome.action.onClicked.addListener(() => enqueue(async () => {
      const stored = await chrome.storage.local.get(KEY);
      const hidden = stored[KEY] !== true;
      await chrome.storage.local.set({[KEY]: hidden});
      const saved = await chrome.storage.local.get(KEY);
      if (saved[KEY] !== hidden) throw new Error('Panel preference was not saved');
      await showState(hidden);
    }));
    chrome.runtime.onInstalled.addListener(() => enqueue(restore));
    chrome.runtime.onStartup.addListener(() => enqueue(restore));
    enqueue(restore);
    return;
  }

  // Both content-script groups can run on the same page.
  if (globalThis.RY132PanelVisibility) return;
  const hosts = new Set();
  let hidden = true; // Do not flash a panel before reading a saved OFF preference.
  let revision = 0;
  function apply(host) {
    if (host.hasAttribute(ATTRIBUTE) !== hidden) host.toggleAttribute(ATTRIBUTE, hidden);
  }
  function update(value) {
    hidden = value === true;
    for (const host of hosts) apply(host);
  }
  globalThis.RY132PanelVisibility = {
    attach(host, root) {
      if (hosts.has(host)) return;
      hosts.add(host);
      const style = document.createElement('style');
      // Keep the page/route-specific display state and all entered values intact.
      style.textContent = ':host([' + ATTRIBUTE + ']){display:none!important}';
      root.append(style);
      apply(host);
    }
  };
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !Object.prototype.hasOwnProperty.call(changes, KEY)) return;
    revision++;
    update(changes[KEY].newValue);
  });
  const initialRevision = revision;
  chrome.storage.local.get(KEY).then(stored => {
    if (revision === initialRevision) update(stored[KEY]);
  }).catch(() => {
    // If the preference cannot be read, do not undo a possible saved OFF state.
  });
})();
