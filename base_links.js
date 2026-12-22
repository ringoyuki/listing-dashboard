/* Search works without a saved link. Nothing is sent to BASE until a user follows a link. */
(function () {
  'use strict';
  const STORE = 'ry132_base_links_v1';
  const ADMIN = 'https://admin.thebase.com';
  const SHOP = 'https://ringoyuki.shopselect.net';
  const SEARCH = SHOP + '/search?q=';
  const ADMIN_SEARCH = ADMIN + '/shop_admin/items/?page=1&search=';
  const PUBLIC = SHOP + '/items/';
  const EDIT = ADMIN + '/shop_admin/items/edit/';
  const validId = /^[1-9]\d{0,19}$/;

  function parseId(value) {
    const text = value.trim();
    if (!/^https:\/\/(?:admin\.thebase\.com|ringoyuki\.shopselect\.net)\//i.test(text) ||
        /[\s\\]/.test(text) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(text)) return '';
    try {
      const u = new URL(text);
      const m = u.origin === SHOP ? /^\/items\/([1-9]\d{0,19})\/?$/.exec(u.pathname)
        : u.origin === ADMIN ? /^\/(?:shop_admin\/)?items\/edit\/([1-9]\d{0,19})\/?$/.exec(u.pathname) : null;
      return m ? m[1] : '';
    } catch (_) { return ''; }
  }

  // Use the same identity as the Shops import. A partial query is never a binding.
  function binding(item, code) {
    const match = String(item.urls && item.urls.mercari_shops || '').match(/\/products?\/([a-zA-Z0-9_-]+)\/?(?:[?#].*)?$/);
    const id = String(item.shopItemId || (match && match[1]) || '').trim();
    return id ? JSON.stringify([id, code]) : '';
  }
  function read() {
    const raw = localStorage.getItem(STORE);
    if (raw === null) return {};
    const map = JSON.parse(raw);
    if (!map || typeof map !== 'object' || Array.isArray(map) ||
        Object.values(map).some(id => typeof id !== 'string' || !validId.test(id))) throw Error('bad data');
    return map;
  }
  function link(url, text, cls) {
    return '<a class="pbtn '+cls+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+text+'</a>';
  }
  function saved(key, map) {
    if (!key) return '';
    if (!map) return '<span class="plat-note">URL保存を利用できません</span>';
    return '<button type="button" class="pbtn base-config" data-base-key="'+esc(key)+'">'+
      (map[key] ? 'URL変更' : 'URL登録')+'</button>';
  }
  function direct(id) {
    return id ? link(EDIT+id, '編集画面', 'base-direct')+link(PUBLIC+id, '商品ページ', 'base-direct') : '';
  }
  let map;
  function refresh() {
    try { map = read(); } catch (_) { map = null; }
    document.querySelectorAll('#results .base-row[data-binding]').forEach(row => {
      const key = row.dataset.binding;
      row.querySelector('.base-config-action').innerHTML = saved(key, map);
      row.querySelector('.base-direct-slot').innerHTML = direct(map && map[key]);
    });
  }
  refresh();
  window.addEventListener('storage', e => { if (e.key === STORE || e.key === null) refresh(); });
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });

  function row(item) {
    const code = String(item.code || '').trim(), title = String(item.title || '').trim();
    const key = binding(item, code);
    // BASE uses the exact same suggested/copy amount as Shops. It is not fetched from BASE.
    const price = item.price ? platPriceBadge('mercari_shops', item.price) : '';
    const actions = (code ? link(ADMIN_SEARCH+encodeURIComponent(code), '管理画面で検索', 'base-admin') : '') +
      (code ? link(SEARCH+encodeURIComponent(code), 'コードで検索', 'pbtn-code') : '') +
      (title ? link(SEARCH+encodeURIComponent(title), 'タイトルで検索', 'pbtn-title') : '');
    return '<div class="plat-row base-row"'+(key ? ' data-binding="'+esc(key)+'"' : '')+'>'+
      '<div class="plat-name"><span class="base-mark" aria-hidden="true"></span>BASE</div>'+
      '<div class="plat-price base-config-slot">'+price+'<span class="base-config-action">'+saved(key, map)+'</span></div>'+
      '<div class="plat-actions"><span class="base-direct-slot">'+direct(key && map && map[key])+'</span>'+
      actions+'</div></div>';
  }

  function edit(button) {
    const key = button.dataset.baseKey, code = JSON.parse(key)[1];
    const title = button.closest('.rcard').querySelector('.rtitle').textContent;
    const old = map && map[key];
    const dlg = document.createElement('dialog');
    dlg.className = 'base-dialog';
    dlg.setAttribute('aria-labelledby','base-heading');
    dlg.innerHTML = '<form novalidate><h2 id="base-heading">BASEの商品URL</h2>'+
      '<p class="base-product"></p><label for="base-url">商品ページか編集画面のURLを貼り付けてください</label>'+
      '<input id="base-url" type="url" placeholder="https://…" autocomplete="off" required autofocus>'+
      '<p class="base-help">両方のリンクをこのブラウザに保存します。BASEの商品や在庫は変わりません。</p>'+
      '<p class="base-error" role="alert"></p><div class="base-controls">'+
      '<button type="button" class="pbtn pbtn-shops base-unlink">紐付け解除</button>'+
      '<button type="button" class="pbtn pbtn-title base-cancel">キャンセル</button>'+
      '<button type="submit" class="pbtn base-submit">保存</button></div></form>';
    const input = dlg.querySelector('input'), error = dlg.querySelector('.base-error');
    dlg.querySelector('.base-product').textContent = (code ? code+'　' : '')+title;
    if (old) input.value = PUBLIC+old;
    const unlink = dlg.querySelector('.base-unlink');
    if (!old) unlink.remove();
    dlg.addEventListener('close', () => dlg.remove(), {once:true});
    dlg.querySelector('.base-cancel').onclick = () => dlg.close();
    function commit(id) {
      try {
        const latest = read();
        if (latest[key] !== old) {
          refresh();
          error.textContent = '別の画面で変更されました。いったん閉じて登録内容を確認してください。';
          return;
        }
        if (id) {
          const other = Object.keys(latest).find(k => k !== key && latest[k] === id);
          if (other) {
            const previous = JSON.parse(other);
            if (!confirm('このBASE商品は別の出品（'+(previous[1] || previous[0])+'）に登録済みです。元の紐付けを外し、表示中の商品に移しますか？')) return;
            delete latest[other];
          }
          latest[key] = id;
        } else delete latest[key];
        const value = JSON.stringify(latest);
        localStorage.setItem(STORE, value);
        if (localStorage.getItem(STORE) !== value) throw Error('save failed');
      } catch (_) {
        error.textContent = '保存を確認できません。このブラウザの空き容量や保存設定を確認してください。';
        return;
      }
      dlg.close();
      refresh();
      if (typeof showToast === 'function') showToast(id ? 'BASEのリンクを保存しました' : 'BASEの紐付けを解除しました');
    }
    unlink.onclick = () => {
      if (old && confirm('このブラウザの紐付けだけを解除しますか？ BASEの商品は残ります。')) commit('');
    };
    dlg.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const id = parseId(input.value);
      if (!id) {
        error.textContent = 'RINGO YUKIの商品ページか、BASEの個別の編集画面のURLが必要です。検索一覧は登録できません。';
        input.focus();
        return;
      }
      if (old && old !== id && !confirm('BASEの商品IDを '+old+' から '+id+' に変更しますか？')) return;
      commit(id);
    };
    document.body.appendChild(dlg);
    dlg.showModal();
    input.select();
  }
  document.getElementById('results').addEventListener('click', e => {
    const button = e.target.closest('button[data-base-key]');
    if (button) edit(button);
  });
  window.RYBaseLinks = {row};
})();
