/* Current CSV search only. Historical dictionaries are never search results. */
function doSearch(){
  var code  = document.getElementById('inp-code').value.trim();
  var title = document.getElementById('inp-title').value.trim();
  if (!code && !title){ showToast('管理番号か商品名を入力してください'); return; }

  var lc = code.toLowerCase();
  var lt = title.toLowerCase();

  var matched = items.filter(function(item){
    if (item.csvAbsent) return false;
    var matchCode = false;
      if (code) {
        var ic = (item.code || '').toLowerCase();
        var it = (item.title || '').toLowerCase();
        if (ic && (ic.indexOf(lc) >= 0 || lc.indexOf(ic) >= 0)) matchCode = true;
        if (it && (it.indexOf(lc) >= 0 || lc.indexOf(it) >= 0)) matchCode = true;
      }
      var matchTitle = false;
      if (title) {
        var it2 = (item.title || '').toLowerCase();
        if (it2.indexOf(lt) >= 0) {
          matchTitle = true;
        }
      }
      if (code && title) return matchCode || matchTitle;
      if (code) return matchCode;
      if (title) return matchTitle;
      return false;
  });

  // 完全一致を上位に
  matched.sort(function(a,b){
    var aE = (code && a.code && a.code.toLowerCase()===lc) ? 0 : 1;
    var bE = (code && b.code && b.code.toLowerCase()===lc) ? 0 : 1;
    return aE - bE;
  });

  var fPub = document.getElementById('filter-public') ? document.getElementById('filter-public').checked : true;
  var fPrivStock = document.getElementById('filter-private-stock') ? document.getElementById('filter-private-stock').checked : true;
  var fPriv = document.getElementById('filter-private') ? document.getElementById('filter-private').checked : true;
  var fSold = document.getElementById('filter-sold') ? document.getElementById('filter-sold').checked : true;

  matched = matched.filter(function(item){
    var isPrivStock = (item.stock >= 1 && item.status === '1');
    var isPub = (item.stock >= 1 && item.status !== '1');
    var isPriv = (item.stock < 1 && item.status === '1');
    var isSold = (item.stock < 1 && item.status !== '1');
    
    if (isPub && !fPub) return false;
    if (isPrivStock && !fPrivStock) return false;
    if (isPriv && !fPriv) return false;
    if (isSold && !fSold) return false;
    return true;
  });

  var el = document.getElementById('results');

  if (!matched.length) {
    el.innerHTML = renderNotFound(code, title);
    return;
  }

  el.innerHTML = matched.slice(0,20).map(function(item){
    return renderCard(item, code, title);
  }).join('');
}

// ===== 商品が見つからない場合 =====
function renderNotFound(code, title) {
  var warn = '';
  if (code) {
    warn = '<div class="warn-box">'
      + '<div class="warn-title">⚠ 「' + esc(code) + '」は最新CSVに一致する商品がありません</div>'
      + '<div class="warn-body">管理番号の変更やCSVの更新状況をご確認ください。この表示だけでは在庫なし・売却済みとは判断できません。</div>'
      + '</div>';
  }

  // それでも各プラットで検索できるボタンを表示
  var rows = PLATS.map(function(p){
    if (p.key === 'mercari_shops') {
        var su = 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products?keyword=' + encodeURIComponent(code);
        return '<div class="plat-row">'
          + '<div class="plat-name">' + p.emoji + ' ' + p.name + '</div>'
          + '<div class="plat-actions"><span style="color:#f87171;font-size:0.85rem;margin-right:10px;font-weight:bold;">CSV該当なし</span><a href="'+esc(su)+'" target="_blank" class="pbtn pbtn-shops">↗ 検索で開く</a></div>'
          + '</div>';
      }
    var actions = '';
    if (p.codeSearch && code)  actions += '<a href="'+esc(makeUrl(p.key,'code',code,title))+'" target="_blank" class="pbtn pbtn-code">コードで検索</a>';
    if (p.titleSearch) actions += '<a href="'+esc(makeUrl(p.key,'title',code,title))+'" target="_blank" class="pbtn pbtn-title">タイトルで検索</a>';
    if (p.key === 'yahoo_auction') actions = '<a href="'+esc(makeUrl('yahoo_auction','title',code,title))+'" target="_blank" class="pbtn pbtn-title">タイトルで検索</a>';
    return '<div class="plat-row">'
      + '<div class="plat-name">' + p.emoji + ' ' + p.name + '</div>'
      + '<div class="plat-actions">' + (actions||'<span class="plat-note">入力が必要</span>') + '</div>'
      + '</div>';
  }).join('');

  return warn
    + '<div class="rcard">'
    + '<div class="rcard-info" style="border-color:rgba(239,68,68,.3)">'
    + (code  ? '<span class="rcode" style="color:var(--red);border-color:rgba(239,68,68,.3);background:rgba(239,68,68,.08)">'+esc(code)+'</span>' : '')
    + (title ? '<span class="rtitle">'+esc(title)+'</span>' : '')
    + '<span style="font-size:.72rem;color:var(--red);font-weight:700">CSV該当なし</span>'
    + '</div>'
    + '<div class="plat-rows">' + rows + '</div>'
    + '</div>';
}


