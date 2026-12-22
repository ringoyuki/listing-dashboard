/* Read the last imported Shops product CSV on demand. No sales or storage writes. */
(() => {
  'use strict';
  const zCode = /^Z(?!0+$)\d{4,}(?:_\d+)*$/;
  const oldCode = /^[A-E]\d{3,}(?:_\d+)*$/;
  const norm = value => String(value || '').normalize('NFKC').trim().toUpperCase();
  const productBase = 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/';
  const cleanId = id => /^[a-zA-Z0-9_-]+$/.test(id);
  function stamp(raw) {
    const match = String(raw || '').trim().match(/^(\d{4})[/-](\d\d?)[/-](\d\d?) (\d\d?):(\d\d)(?::(\d\d))?$/);
    if (!match) return '';
    const [, y, m, d, h, min, sec='00'] = match;
    const pad = x => x.padStart(2,'0');
    const iso = y+'-'+pad(m)+'-'+pad(d)+'T'+pad(h)+':'+min+':'+sec;
    const date = new Date(iso+'Z');
    return Number.isFinite(+date) && date.toISOString().startsWith(iso) ? iso : '';
  }

  // A previous listing may have had its SKU cleared or replaced with Z0001.
  // Use only complete identifiers inside a management-number block.
  function identify(row) {
    const sku = norm(row['SKU1_商品管理コード']);
    const codes = new Set();
    if (zCode.test(sku) || oldCode.test(sku)) codes.add(sku);
    const lines = String(row['商品説明'] || '').split(/\r\n?|\n/);
    for (let i=0; i<lines.length; i++) {
      if (!/^[●■▲〇□△]?\s*管理番号/.test(lines[i].trim())) continue;
      const inline = norm(lines[i].split('管理番号')[1]).replace(/^[:\s]+/,'');
      const value = /^(?:Z|[A-E])/.test(inline) ? inline : norm(lines.slice(i+1,i+5).find(s=>s.trim()));
      if (oldCode.test(value) || zCode.test(value)) codes.add(value);
    }
    const zs = [...codes].filter(c=>zCode.test(c));
    const originals = [...codes].filter(c=>oldCode.test(c));
    const ambiguous = zs.length>1 || originals.length>1 || (sku && !codes.has(sku));
    return {z:zs[0] || '', original:originals[0] || '', ambiguous:!!ambiguous};
  }

  function select(table) {
    const extra = table.headers.filter(h=>/^SKU(?:[2-9]|\d{2,})_(ID|商品管理コード|現在の在庫数)$/.test(h));
    const idCounts = new Map(), byCode = new Map(), drafts = [];
    for (const row of table.rows) {
      const id = row['商品ID'];
      idCounts.set(id,(idCounts.get(id)||0)+1);
      const status = row['商品ステータス'].trim();
      const {z,original,ambiguous} = identify(row);
      if (!z && !original) continue;
      const multi = extra.some(h=>row[h].trim()!=='');
      const qty = row['SKU1_現在の在庫数'].trim();
      const stock = !multi && /^\d+$/.test(qty) && Number.isSafeInteger(+qty) ? +qty : null;
      const item = {id, z, original, status, stock, title:row['商品名'],
        registered:stamp(row['商品登録日時']), updated:stamp(row['最終更新日時']),
        uncertain:ambiguous || multi || !cleanId(id)};
      for (const code of [original,z].filter(Boolean)) {
        if (!byCode.has(code)) byCode.set(code,[]);
        byCode.get(code).push(item);
      }
      if (status === '1') drafts.push(item);
    }
    const out = [];
    for (const item of drafts) {
      const unique = x => !x.uncertain && idCounts.get(x.id)===1;
      const related = new Set([item.original,item.z].flatMap(k=>byCode.get(k)||[]));
      related.delete(item);
      const next = related.size===1 ? [...related][0] : null;
      const match = next && unique(item) && unique(next) && next.status==='2' &&
        next.id!==item.id && item.registered && next.registered>item.registered &&
        (!item.original || !next.original || item.original===next.original);
      // A Z mark alone is useful for cleanup, but is not proof of a replacement.
      if (!item.z && !match) continue;
      item.newer = match ? next : null;
      item.link = cleanId(item.id) && idCounts.get(item.id)===1 ? productBase+item.id : '';
      item.group = item.stock===null ? 'unknown' : item.stock===0 ? 'zero' : 'positive';
      out.push(item);
    }
    return out.sort((a,b)=>(a.updated||'~').localeCompare(b.updated||'~') || a.id.localeCompare(b.id));
  }

  const $ = id=>document.getElementById(id);
  const panel=$('relist-drafts'), source=$('rd-source'), list=$('rd-list');
  const find=$('rd-find'), tools=$('rd-tools'), more=$('rd-more'), count=$('rd-count');
  const pageSize=20;
  let all=[], group='all', limit=pageSize, revision='', request=0, timer;
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    node.textContent=text;
    return node;
  };
  function rowFor(item) {
    const row=el('div','rd-item','');
    row.setAttribute('role','listitem');
    const info=el('div','rd-info','');
    const codes=[item.z,item.original].filter(Boolean).join(' / ');
    info.append(el('strong','rd-id',codes),
      el('span','rd-meta',item.updated ? '更新 '+item.updated.slice(0,10).replaceAll('-','/') : '更新日不明'),
      el('p','rd-title',item.title||'商品名なし'));
    const next=item.newer;
    const label=next ? '新出品 '+next.registered.slice(0,10).replaceAll('-','/')+
      (next.stock===null?' ・ 在庫不明':next.stock===0?' ・ 在庫0':' ・ 公開中') : '新出品未照合';
    info.append(el('p',next?'rd-meta':'rd-meta rd-check',label));
    const stock=el('span','rd-status',item.stock===null?'在庫要確認':'在庫 '+item.stock);
    stock.dataset.stock=item.group;
    row.append(info,stock);
    if (item.link) {
      const a=el('a','rd-open','非公開商品を開く ↗');
      a.href=item.link;
      a.target='_blank';
      a.rel='noopener noreferrer';
      a.setAttribute('aria-label',codes+' の非公開商品をShopsで開く');
      row.append(a);
    } else row.append(el('span','rd-meta','商品ID要確認'));
    return row;
  }
  function render() {
    const word=norm(find.value);
    const matches=all.filter(x=>(group==='all'||x.group===group) &&
      (!word||norm([x.z,x.original,x.title].join(' ')).includes(word)));
    list.replaceChildren(...matches.slice(0,limit).map(rowFor));
    if (!matches.length) list.append(el('p','rd-meta','この条件の下書きはありません。'));
    more.hidden=matches.length<=limit;
    more.textContent='続きを表示（残り'+Math.max(0,matches.length-limit)+'件）';
  }
  function filters() {
    const buttons=[];
    for (const [key,name] of [['all','すべて'],['zero','在庫0'],['positive','在庫あり'],['unknown','在庫要確認']]) {
      const n=key==='all'?all.length:all.filter(x=>x.group===key).length;
      if (!n && key==='unknown') continue;
      const button=el('button','',name+'（'+n+'件）');
      button.type='button';
      button.setAttribute('aria-pressed',String(group===key));
      button.addEventListener('click',()=>{
        group=key;
        limit=pageSize;
        for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
        render();
      });
      buttons.push(button);
    }
    $('rd-filters').replaceChildren(...buttons);
  }
  function clear(message) {
    revision='';
    all=[];
    list.replaceChildren();
    count.textContent='';
    tools.hidden=true;
    source.textContent=message;
  }
  async function refresh() {
    const ticket=++request;
    try {
      if (!revision) source.textContent='ShopsのCSVを確認中…';
      const r=await SharedShopsCsv.read();
      if (ticket!==request || !panel.open) return;
      if (!r) return clear('上の「CSV更新」からShopsの商品CSVを取り込んでください。');
      if (revision && r.revision===revision) return;
      const table=ShopsCsvReview.parse(r.text,'product');
      if (!['商品登録日時','商品説明','SKU1_商品管理コード'].every(h=>table.headers.includes(h))) {
        return clear('照合に必要な列がありません。Shopsの商品CSVを確認してください。');
      }
      all=select(table);
      revision=r.revision;
      group='all';
      limit=pageSize;
      find.value='';
      count.textContent=all.length+'件';
      source.textContent=r.name+'　'+(all.length ? '更新日の古い順' : '該当する下書きはありません。');
      tools.hidden=!all.length;
      filters();
      render();
    } catch {
      if (ticket===request) clear('下書きを確認できませんでした。「CSV更新」で商品CSVを確認してください。');
    }
  }
  function changed() {
    ++request;
    clearTimeout(timer);
    clear('ShopsのCSVを確認中…');
    if (panel.open) timer=setTimeout(refresh,0);
  }
  panel.addEventListener('toggle',()=>{ if(panel.open) refresh(); });
  find.addEventListener('input',()=>{limit=pageSize;render();});
  more.addEventListener('click',()=>{limit+=pageSize;render();});
  window.addEventListener('shared-csv-updated',changed);
  window.addEventListener('ry-durable-external',e=>{if (e.detail?.key===SharedShopsCsv.KEY) changed();});
  window.addEventListener('storage',e=>{if (e.key===SharedShopsCsv.KEY || e.key===null) changed();});
})();
