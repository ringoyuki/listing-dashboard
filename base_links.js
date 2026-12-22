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

  // Use the same identity as the Shops import. A partial query is never a binding.
  function binding(item, code) {
    const match = String(item.urls && item.urls.mercari_shops || '').match(/\/products?\/([a-zA-Z0-9_-]+)\/?(?:[?#].*)?$/);
    const id = String(item.shopItemId || (match && match[1]) || '').trim();
    return id ? JSON.stringify([id, code]) : '';
  }
  // Preserve existing browser associations. There is no setup step or new write.
  function readLinks() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE) || '{}');
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch (_) { /* Search remains available if browser storage is unavailable. */ }
    return {};
  }
  let links = readLinks();
  function action(url, label, hint) {
    return '<a class="pbtn base-direct" href="'+esc(url)+'" title="'+esc(hint)+
      '" target="_blank" rel="noopener noreferrer">'+label+'</a>';
  }
  function actions(key, query) {
    const id = key && links[key];
    if (typeof id === 'string' && validId.test(id)) {
      return action(EDIT+id, '編集画面', 'BASEの編集画面を開く') +
        action(PUBLIC+id, '商品ページ', 'BASEの商品ページを開く');
    }
    if (!query) return '';
    const q = encodeURIComponent(query);
    return action(ADMIN_SEARCH+q, '編集画面', 'BASE管理画面で「'+query+'」を検索。商品名を押して編集') +
      action(SEARCH+q, '商品ページ', 'BASEショップで「'+query+'」を検索。商品を押して表示');
  }
  function refresh() {
    links = readLinks();
    document.querySelectorAll('#results .base-row[data-binding]').forEach(row => {
      row.querySelector('.plat-actions').innerHTML = actions(row.dataset.binding, row.dataset.query);
    });
  }
  window.addEventListener('storage', e => { if (e.key === STORE || e.key === null) refresh(); });
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });

  function row(item) {
    const code = String(item.code || '').trim();
    const query = code || String(item.title || '').trim();
    const key = binding(item, code);
    const price = item.price ? platPriceBadge('mercari_shops', item.price) : '';
    const attrs = key ? ' data-binding="'+esc(key)+'" data-query="'+esc(query)+'"' : '';
    return '<div class="plat-row base-row"'+attrs+'>'+
      '<div class="plat-name"><span class="base-mark" aria-hidden="true"></span>BASE</div>'+
      '<div class="plat-price">'+price+'</div>'+
      '<div class="plat-actions">'+actions(key, query)+'</div></div>';
  }
  window.RYBaseLinks = {row};
})();
