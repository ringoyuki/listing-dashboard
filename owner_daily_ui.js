(async () => {'use strict';await RYDurableStorage.ready;const DB = RYDurableStorage;await (window.OwnerEntryReady || Promise.resolve());
  const q = new URL(location.href).searchParams;if (q.get('worker') !== 'OWNER' || q.get('owner') === '1' || q.get('normal') !== '1') return;
  if (!window.RY132OwnerWork) await new Promise((r) => window.addEventListener('ry132-owner-api-ready', r, { once: true }));
  const D = OwnerDaily;let raw = DB.getItem(D.KEY),state,opened = q.get('daily') === '1',active = null,reviewKey = null;
  try {state = raw ? JSON.parse(raw) : D.empty();if (state.format !== D.FORMAT) throw Error('形式不一致');} catch {return;}
  await OwnerResponsibility.prepare(D.queue(state).map(r=>r.c));try{await OwnerResponsibility.refresh();}catch{}
  const el = (tag, text, parent) => {const n = document.createElement(tag);n.textContent = text || '';if (parent) parent.append(n);return n;};
  const section = el('section', '');section.id = 'owner-daily';section.hidden = !opened;
  document.getElementById('nav').before(section);
  const status = el('p', '', section);status.setAttribute('role', 'status');
  async function save(next) {if (DB.getItem(D.KEY) !== raw) throw Error('別画面で更新されました。再読み込みしてください');const out = JSON.stringify(next);await DB.setItem(D.KEY, out, raw);if (DB.getItem(D.KEY) !== out) throw Error('保存を確認できません');raw = out;state = next;}
  function button(text, fn, parent, disabled = false, disposition = false) {const b = el('button', text, parent);b.disabled = disabled;b.onclick = async () => {if (window.RY132Saving) return;window.RY132Saving = true;b.disabled = true;try {if(!disposition&&b.closest('.daily-card')&&active&&!active.completed){if(saleOf(active))throw Error('売却済みです。セールは開始しません。');await OwnerResponsibility.assertOwner(active.c);const check=D.proposal(active.c,getContext());if(check.blocked&&!b.textContent.includes('販売中・商談なし')&&!b.textContent.includes('開催中のセールを引き継ぐ'))throw Error(check.blocked);}await fn(b);} catch (e) {status.textContent = e.message;status.style.color = '#ffb4b4';} finally {window.RY132Saving = false;if (b.isConnected) b.disabled = disabled;}};return b;}
  function link(text, url, p) {const a = el('a', text, p);a.href = url;a.target = '_blank';a.rel = 'noopener noreferrer';a.className = 'daily-link';return a;}
  function copy(text, label, p, disabled) {return button(label, async (b) => {await navigator.clipboard.writeText(text);const old = b.textContent;b.textContent = '✓ コピーしました';b.classList.remove('daily-flash');void b.offsetWidth;b.classList.add('daily-flash');status.textContent = 'コピーしました。商品の価格変更・投稿は商品ページで行ってください。';setTimeout(() => {if (b.isConnected) b.textContent = old;}, 1100);}, p, disabled);}
  let sharedCatalog = null,sharedDay = null,sharedRevision = null,csvBlocked = false;
  async function refreshCatalog() {try {const r = await SharedShopsCsv.read();if (!r || OwnerDaily.day(Date.parse(r.importedAt)) !== OwnerDaily.day(Date.now())) {sharedCatalog = null;sharedDay = null;return;}if (r.revision !== sharedRevision) {sharedCatalog = SingleWork.csv(SingleWork.empty(), r.text, r.name, Date.now()).catalog;sharedRevision = r.revision;}sharedDay = OwnerDaily.day(Date.parse(r.importedAt));} catch {sharedCatalog = null;sharedDay = null;}if (opened && csvBlocked && sharedCatalog && sharedDay === D.day(Date.now()) && !document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) render();}
  function getContext() {const base = window.RY132OwnerWork?.context() || { records: [], catalog: [] };const c={...base,...OwnerResponsibility.context([...base.records.flatMap(r=>r.items),...rows().map(r=>r.c)])};return sharedCatalog ? { ...c, catalog: sharedCatalog, csvDay: sharedDay } : c;}
  function rows() {return D.queue(state);}
  function saleOf(r){
    const local=state.candidateSales?.[r.key];
    if(local&&!local.cancelledAt)return local;
    const j=window.RY132OwnerWork.candidateSale(r.c);
    return j?{via:j.soldVia||j.platform,id:j.id}:null;
  }
  const pendingRow=r=>!r.completed&&!saleOf(r);
  function recordSale(r,parent){
    const box=el('details','',parent);box.className='daily-sold';el('summary','売却済みを記録',box);
    const label=el('label','売れた販路',box),via=el('select','',label);via.setAttribute('aria-label','売れた販路');
    for(const [v,t] of [['','選んでください'],...Object.entries(NormalSales.soldChannels)])el('option',t,via).value=v;
    const saveButton=button('売却済みを記録',async()=>{
      const name=NormalSales.soldChannels[via.value];
      if(!name||!confirm(r.c.code+' ／ '+name+'で売却済みですか？\nこの商品の作業を終了します。販売サイトは変更しません。'))return;
      if(DB.getItem(D.KEY)!==raw||saleOf(r))throw Error('候補が更新されました。画面を更新してください。');
      const registered=await window.RY132OwnerWork.recordCandidateSale(r.c,via.value);
      if(!registered){
        // A candidate can predate its first owner work item. No fictitious
        // sale start, discount or staff credit is needed to close it.
        if(r.completed)throw Error('該当商品のオーナー作業JSONを確認してください。');
        const record={at:new Date().toISOString(),via:via.value};
        await save({...state,candidateSales:{...state.candidateSales,[r.key]:record}});
      }
      active=null;reviewKey=null;await window.RY132OwnerWork.refresh();render();
      status.textContent=r.c.code+' を'+name+'で売却済みと記録しました。';
    },box,false,true);
    saveButton.disabled=true;via.onchange=()=>{saveButton.disabled=!via.value;};
  }
  function linked(r, context = getContext()) {return context.records.filter((x) => x.role === 'OWNER').flatMap((x) => x.items).find((j) => j.pinpointKey === r.key);}
  let syncing = false,syncError = '';
  async function syncCompleted() {if (syncing) return;syncing = true;syncError = '';try {for (const r of rows().filter((r) => r.completed)) {try {await window.RY132OwnerWork.linkPinpoint(r, getContext().catalog);} catch (e) {syncError = r.c.code + '：終了予定の登録待ち — ' + e.message;break;}}} finally {syncing = false;}}
  async function undo(r) {await window.RY132OwnerWork.cancelPinpoint(r.key);await save(D.markDone(state, r.key, false));reviewKey = null;active = r;await window.RY132OwnerWork.refresh();render();}
  async function openNormal(id) {if(!await window.RY132OwnerWork.open(id))return;opened = false;section.hidden = true;document.getElementById('nav').hidden = false;document.querySelector('.layout').hidden = false;document.querySelector('footer').hidden = false;mount();document.getElementById('detail').scrollIntoView({block:'start'});}

  function toggle() {opened = !opened;section.hidden = !opened;document.getElementById('nav').hidden = opened;document.querySelector('.layout').hidden = opened;document.querySelector('footer').hidden = opened;updateButton();if (opened) render();}
  function updateButton() {const tools = document.getElementById('tools');if (!tools) return;let b = document.getElementById('daily-open');if (!b) {b = button('', toggle, tools);b.id = 'daily-open';b.style.cssText = 'background:#75511c;border-color:#f2c879;font-weight:bold';}const count = rows().filter(pendingRow).length;b.textContent = opened ? '通常作業へ戻る' : 'ピンポイントセール' + (count ? '（' + count + '件）' : '');b.setAttribute('aria-expanded', String(opened));}
  function mount() {updateButton();section.hidden = !opened;if (opened) {document.getElementById('nav').hidden = true;document.querySelector('.layout').hidden = true;document.querySelector('footer').hidden = true;}}
  function render() {
    csvBlocked = false;section.replaceChildren();el('h2', 'ピンポイントセール｜オーナー専用', section);section.append(status);status.textContent = syncError;if (syncError) status.style.color = '#ffb4b4';
    const all=rows(),pending=all.filter(pendingRow),done=all.filter(r=>r.completed),sold=all.filter(r=>saleOf(r)),today=D.day(Date.now());
    active = reviewKey && done.find((r) => r.key === reviewKey) || pending.find((r) => r.key === active?.key) || pending[0] || null;
    el('p','好きなときに商品を選んで始められます。開始の期限はありません。',section);
    el('p','未実施 '+pending.length+'件 ／ 今日追加 '+all.filter(r=>r.date===today).length+'件',section).className='daily-summary';
    const context = getContext(),follow = done.map((r) => ({ r, j: linked(r, context) })).filter((x) => x.j);
    const optional=follow.filter(({j})=>NormalSales.pinpointChoice(j,Date.now()));
    if (follow.length) {
      const schedule = follow.filter(({j})=>j.stage==='active').map(({r,j}) => {
        const notice = NormalSales.pinpointNoticeDate(j),end = D.day(Date.parse(j.endAt)),expired = Date.now() >= Date.parse(j.endAt);
        const due = expired || !j.announced && (j.rescheduledSale || today >= notice);
        const task = expired ? '終了・価格復帰' : j.announced ? '終了処理' : j.rescheduledSale ? '変更後のコメント' : today > notice ? '前日告知の確認' : '終了前日コメント';
        return {r,j,due,task,date:expired||j.announced?end:j.rescheduledSale?today:notice,end,expired};
      }).sort((a,b)=>a.date.localeCompare(b.date)||a.r.c.code.localeCompare(b.r.c.code));
      const short = date => date.slice(0,4) === today.slice(0,4) ? Number(date.slice(5,7)) + '/' + Number(date.slice(8)) : date;

      for (const due of [true,false]) {
        const group = schedule.filter(x=>x.due===due);if(!group.length)continue;
        const area = el(due?'div':'details','',section);area.className='daily-schedule'+(due?' is-due':'');
        el(due?'h3':'summary',(due?'実施中のセール｜告知・終了処理':'実施中のセール｜今後の告知・終了処理')+'（'+group.length+'件）',area);
        const wrap=el('div','',area);wrap.className='daily-table-wrap';const table=el('table','',wrap);
        const head=el('tr','',el('thead','',table));for(const text of ['商品','次の作業','対応日',''])el('th',text,head).scope='col';
        const body=el('tbody','',table);
        for(const x of group){const tr=el('tr','',body),product=el('td','',tr);el('strong',x.r.c.code,product);const title=el('span',x.r.c.title,product);title.className='daily-product-title';title.title=x.r.c.title;
          const task=el('td','',tr);el('span',x.task,task);if(x.j.stage==='active'&&!x.expired&&!x.j.announced)el('small','終了処理 '+short(x.end),task);if(x.j.stage==='active'&&x.j.announced)el('small','前日告知済み',task);
          el('td',x.date===today?'今日':short(x.date),tr).className='daily-date';const controls=el('td','',tr);const b=button(due?'作業を開く':'詳細',async()=>await openNormal(x.j.id),controls);b.setAttribute('aria-label',x.r.c.code+' '+(due?'作業を開く':'詳細'));}
      }
    }
    const others=follow.filter(({r,j})=>!saleOf(r)&&!NormalSales.pinpointChoice(j,Date.now())&&
      !['active','sold','unlisted','reincarnating','hold'].includes(j.stage)&&!(j.stage==='wait'&&Date.parse(j.dueAt)>Date.now()));
    for(const [set,label] of [[others,'選択済みの作業'],[optional,'好きなときに選ぶ｜終了済みの商品']]){
      if(!set.length)continue;
      const area=el('details','',section);area.className='daily-optional';
      area.open=!pending.length&&set===optional||set===others;
      el('summary',label+'（'+set.length+'件）',area);
      if(set===optional)el('p','再セール・値下げ・転生出品・売却済みから選べます。',area);
      for(const {r,j} of set){
        const line=el('div','',area);line.className='daily-choice';
        el('strong',r.c.code,line);el('span',r.c.title,line);
        const b=button(set===optional?'販売方法を選ぶ':'作業を開く',()=>openNormal(j.id),line);
        b.setAttribute('aria-label',r.c.code+' '+b.textContent);
      }
    }
    const prev = done.filter(r=>!saleOf(r)).sort((a, b) => a.completed.at.localeCompare(b.completed.at)).at(-1);if (prev) button('一つ前の作業に戻る', () => {reviewKey = prev.key;active = prev;render();}, section);
    if (!pending.length && !follow.length) el('p', '今するピンポイント作業はありません。', section).className='daily-clear';
    const workspace = el('div', '', section);workspace.className = 'daily-workspace';workspace.hidden = !pending.length && !active;const cards = el('div', '', workspace);cards.className = 'daily-tabs';cards.setAttribute('aria-label', '未実施の商品一覧');
    for (const r of pending) {const b = button('', () => {reviewKey = null;active = r;render();}, cards);el('strong', r.c.code, b);el('span', r.c.title, b);b.setAttribute('aria-pressed', String(active?.key === r.key));}
    if (active) card(active, workspace, context);
    if(sold.length){
      const sectionSold=el('details','',section);el('summary','売却済み（'+sold.length+'件）',sectionSold);
      for(const r of sold){
        const rec=saleOf(r),line=el('div','',sectionSold);line.className='daily-choice';
        el('strong',r.c.code,line);el('span',(NormalSales.soldChannels[rec.via]||'売却済み')+' ／ '+r.c.title,line);
        if(rec.id)button('記録・訂正',()=>openNormal(rec.id),line);
        else button('記録を取り消す',async()=>{
          if(!confirm(r.c.code+' の売却済み記録を取り消し、未実施に戻しますか？'))return;
          await save({...state,candidateSales:{...state.candidateSales,[r.key]:{...rec,cancelledAt:new Date().toISOString()}}});render();
        },line);
      }
    }
    if (done.length) {const details = el('details', '', section);el('summary', 'セール実施履歴（' + done.length + '件）', details);for (const r of done.slice().reverse()) {const line = el('div', r.date + ' ' + r.c.code + ' ', details);const j=linked(r,context);el('span',saleOf(r)?'売却済み':j?.saleFinished?'終了記録済み':j?.stage==='active'?'セール中':'記録あり',line);if(j)button('記録・次の作業を見る',async()=>await openNormal(j.id),line);}}
    const intake = el('details', '', section);el('summary', '手動受け取り・バックアップ', intake);el('p', '毎朝の取り込み用。普段は操作不要です。', intake);
    const input = el('textarea', '', intake);input.setAttribute('aria-label', '今日の候補データ');input.rows = 3;input.style.width = '95%';
    button('候補を受け取る', async () => {const feed = JSON.parse(input.value);await OwnerResponsibility.prepare(feed.items||[]);await OwnerResponsibility.refresh(true);if(feed.items.some(c=>!OwnerResponsibility.owned(c)))throw Error('スタッフ側の作業停止を準備してから受け取ります');const before = rows().length;await save(D.merge(state, feed));active = null;render();status.textContent = '受け取り・保存確認済み。新規 ' + (rows().length - before) + '件（重複は追加しません）。';updateButton();}, intake);
    button('候補と下書きを保存', () => {const a = document.createElement('a');a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));a.download = 'オーナー候補_' + D.day(Date.now()) + '.json';a.click();setTimeout(() => URL.revokeObjectURL(a.href), 1000);}, intake);
    mount();
  }
  function card(r, parent, context) {
    const { c, date } = r,now = Date.now(),p = D.proposal(c, context, now),key = date + ':' + c.listingId,stored = state.drafts[key];
    const box = el('article', '', parent);box.className = 'daily-card';el('h3', c.code + '｜' + c.title, box);
    const links = el('div', '', box);link('Shops管理画面 ↗', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(c.shopProductId), links);link('登録済み商品ページ ↗', c.url, links);
    el('p', '個人メルカリ ' + c.currentPrice.toLocaleString() + '円 ／ いいね ' + c.likes + '件', box);
    el('small', '候補 ' + date + ' ／ 確認 ' + new Date(c.checkedAt).toLocaleString('ja-JP'), box);
    if(saleOf(r)){el('strong','売却済み・作業終了',box);return;}
    recordSale(r,box);
    if (r.completed) {const rec = r.completed,plan = state.drafts[key];el('h3', '実施済みの記録', box);el('p', '開始時の記録：価格 ' + Number(rec.price || plan?.price || 0).toLocaleString() + '円 ／ 終了 ' + (rec.endDate || plan?.endDate || '未記録') + ' 24時', box);el('p', '保存 ' + new Date(rec.at).toLocaleString('ja-JP'), box);const j = linked(r, context);if (j) {el('p', 'この商品はオーナー担当です。セール終了後は、好きなときに次の販売方法を選べます。', box);button('記録・次の作業を見る', async () => await openNormal(j.id), box);} else el('p', syncError || '終了予定を登録中です。', box);if(j?.stage==='active'&&j.lastEventId===j.lastCompleted?.id)button('開始記録を取り消してやり直す', async () => await undo(r), box);return;}
    const why = el('details', '', box);el('summary', '選んだ理由', why);el('p', c.reason, why);link('候補シート ↗', r.source, why);
    if (p.j&&!p.fromStaff) button('この商品の通常作業を開く', async () => await openNormal(p.j.id), box);
    if (p.priorSaleCheck&&p.blocked || D.day(Date.parse(c.checkedAt)) !== D.day(now)) {
      const check = el('div', '', box);el('p', '商品ページを開いて、現在価格・いいねを確認してください。', check);
      const pl = el('label', '現在価格（円）', check),pr = el('input', '', pl);pr.type = 'number';pr.value = c.currentPrice;pr.setAttribute('aria-label', '再確認の現在価格');
      const ll = el('label', 'いいね数', check),lk = el('input', '', ll);lk.type = 'number';lk.value = c.likes;lk.setAttribute('aria-label', '再確認のいいね数');
      button(p.priorSaleCheck?'前回の価格復帰・コメント削除済み、販売中・商談なしを確認して保存':'販売中・商談なしを確認して保存', async () => {await save(D.reconfirm(state, key, Number(pr.value), Number(lk.value),Date.now(),!!p.priorSaleCheck));render();status.textContent = '現在価格を保存しました。期限切れの下書きは新しい終了日の案に更新しました。';}, check);
    }
    if(p.fromStaff&&p.j?.stage==='active'&&!p.priorSaleCheck){
      el('p','スタッフの開催中セールを、同じ価格・期限・回数でオーナーへ引き継げます。新しい値下げやコメント投稿は行いません。',box);
      button('開催中のセールを引き継ぐ',async()=>{await save(D.adoptExisting(state,key,p.j));await syncCompleted();await window.RY132OwnerWork.refresh();render();},box);
    }
    if (p.blocked) {csvBlocked = /CSV|Shops在庫/.test(p.blocked);el('p', p.blocked, box).style.color = '#ffb4b4';return;}
    const d = stored || { price: p.amount, endDate: p.endDate, confirmed: false, basePrice: c.currentPrice, confirmedDay: null };
    el('p', p.note, box).className = 'notice';
    const fields = el('div', '', box);fields.className = 'daily-fields';
    const lab = el('label', '今回の価格（円）', fields),amount = el('input', '', lab);amount.type = 'number';amount.min = '300';amount.max = String(c.currentPrice - 1);amount.value = d.price;amount.setAttribute('aria-label', '特別枠の価格');
    const dl = el('label', '終了日（24時まで）', fields),end = el('input', '', dl);end.type = 'date';end.value = d.endDate;end.min = D.day(now);end.setAttribute('aria-label', '特別枠の終了日');
    const saveDraft = async () => {const next = { price: Number(amount.value), endDate: end.value, basePrice: c.currentPrice, confirmed: false, confirmedDay: null };D.validateDraft(c, next);await save({ ...state, drafts: { ...state.drafts, [key]: next } });render();status.textContent = '価格・期限の下書きを保存しました。コメントも更新しました。';};
    button('コメントに反映', saveDraft, fields);
    let text;try {text = D.comment(c, d, now);} catch (e) {el('p', e.message + '。金額・期限を保存し直してください。', box).style.color = '#ffb4b4';return;}
    const controls = el('div', '', box);controls.className = 'daily-actions';
    copy(String(d.price), '金額 ' + d.price.toLocaleString() + '円をコピー', controls, false);
    copy(text, 'セールコメントをコピー', controls, false);
    // The extension can request validation only. The dashboard never performs
    // clipboard operations, posting or completion on behalf of another tab.
    controls.dataset.ryPlan = JSON.stringify({code:c.code,id:c.listingId,shop:c.shopProductId,
      base:c.currentPrice,price:d.price,end:d.endDate,day:D.day(now),comment:text});
    controls.addEventListener('ry132-check-pin-copy',async e=>{
      const nonce=e.detail;
      if(typeof nonce!=='string'||!/^[a-f0-9-]{36}$/.test(nonce))return;
      function current(){
        if(window.ryNormalUpdateRequired||window.RY132Saving||!opened||section.hidden||!controls.isConnected||
           active?.key!==r.key||!pendingRow(r)||DB.getItem(D.KEY)!==raw||
           controls.querySelector('button:disabled')||Number(amount.value)!==d.price||end.value!==d.endDate||
           D.day(Date.now())!==D.day(now))throw Error('作業画面で候補と金額を再確認してください。');
      }
      let ok=false;
      try {
        current();
        await OwnerResponsibility.assertOwner(c);
        current();
        const fresh=D.proposal(c,getContext());
        ok=!fresh.blocked&&fresh.round===p.round&&(stored||fresh.amount===d.price)&&D.comment(c,d)===text;
      }catch{ok=false;}
      controls.dispatchEvent(new CustomEvent('ry132-pin-copy-checked',{detail:JSON.stringify({nonce,ok})}));
    });
    for (const field of [amount, end]) field.addEventListener('input', () => {for (const b of controls.querySelectorAll('button')) b.disabled = true;status.textContent = '金額・期限を保存すると、コピーする文面も更新されます。';});
    el('p', '価格変更・コメント投稿が終わったら、下のボタンで次の商品へ進みます。', box).className = 'daily-note';
    button('実施済みを保存して次へ', async () => {const latest=D.proposal(c,getContext());if(latest.blocked)throw Error(latest.blocked);const d = { price: Number(amount.value), endDate: end.value, round: latest.round || 0 };const pending = rows().filter(pendingRow),i = pending.findIndex((x) => x.key === r.key);await save(D.finish(state, key, d));await syncCompleted();await window.RY132OwnerWork.refresh();reviewKey = null;active = pending[i + 1] || pending.find((x) => x.key !== r.key) || null;render();status.textContent = syncError || c.code + ' を実施済みに保存し、終了予定を通常作業へ登録しました。';section.scrollIntoView({ block: 'start' });}, box).className = 'daily-finish';
    const preview = el('details', '', box);el('summary', 'コメントを見る', preview);el('pre', text, preview).style.cssText = 'white-space:pre-wrap;font:inherit;overflow-wrap:anywhere';
    el('p', '実施前に、現在価格・過去のセール回数・商談の有無を商品ページと通常作業で確認してください。コメントは上の価格へ変更した後に投稿します。', box).className = 'daily-note';
    el('small', '実施済みを保存すると、終了前日の告知と、終了後の価格復帰・コメント削除が通常作業に登録されます。', box);
  }
  const style = el('style', '', document.head);style.textContent = '.layout[hidden]{display:none!important}#owner-daily h2{margin:0;font-size:23px}#owner-daily h3{margin:12px 0}#owner-daily .daily-tabs{display:flex;gap:8px;flex-wrap:wrap}#owner-daily .daily-tabs button{flex:1;min-width:170px;text-align:left;background:#30445b}#owner-daily .daily-tabs button[aria-pressed=true]{border:2px solid #f2c879}#owner-daily .daily-card{border-top:1px solid #526174;margin-top:14px;padding-top:8px}#owner-daily .daily-link{display:inline-block;padding:9px 13px;margin:6px 8px 6px 0;background:#123b2c;color:#fff;border:1px solid #648b75;border-radius:6px;text-decoration:none}#owner-daily .daily-fields{display:flex;flex-wrap:wrap;align-items:end;gap:8px}#owner-daily input{display:block;box-sizing:border-box;width:190px;background:#fff;color:#111}#owner-daily .daily-note{color:#ffd48c;font-size:14px}#owner-daily .daily-actions button{display:inline-block;background:#21844c}#owner-daily details{margin:10px 0}#owner-daily .daily-flash{animation:daily-copy .5s ease-out}@keyframes daily-copy{0%{box-shadow:0 0 0 4px #b9f6c9;background:#55bc7d}100%{box-shadow:0 0 0 0 transparent}}';
  style.textContent += '#owner-daily .daily-workspace{display:grid;grid-template-columns:300px minmax(0,1fr);gap:20px;align-items:start}#owner-daily .daily-tabs{display:flex;flex-direction:column;flex-wrap:nowrap;max-height:72vh;overflow:auto;padding:16px;background:#172535;border-radius:12px}#owner-daily .daily-tabs button{flex:none;width:100%;min-width:0;margin:0 0 6px;box-sizing:border-box}#owner-daily .daily-tabs strong,#owner-daily .daily-tabs span,#owner-daily .daily-tabs small{display:block}#owner-daily .daily-tabs span{font-size:14px;margin:5px 0}#owner-daily .daily-tabs small{font-size:12px}#owner-daily .daily-tabs button[aria-pressed=true]{background:#197287;border-color:#87e8ff}#owner-daily .daily-card{border:0;margin:0;padding:20px;min-width:0;background:#172535;border-radius:12px}#owner-daily .daily-finish{background:#21844c;font-size:18px;font-weight:bold;margin:10px 0}#owner-daily .daily-fields input{max-width:100%}@media(max-width:760px){#owner-daily .daily-workspace{grid-template-columns:1fr}#owner-daily .daily-tabs{max-height:220px}}';
  const scheduleStyle = el('style','',document.head);scheduleStyle.textContent = '#owner-daily .daily-clear{padding:12px 16px;background:#163b32;border:1px solid #39765e;border-radius:8px;color:#c5f7df;font-weight:600}#owner-daily details.daily-schedule summary{font-size:16px;margin-bottom:12px;color:#b7c8d8;cursor:pointer}#owner-daily h2{margin:0 0 8px}#owner-daily .daily-summary{color:#bcd0df;margin:0 0 22px}#owner-daily .daily-schedule{margin:18px 0 24px}#owner-daily .daily-schedule h3{font-size:18px;margin:0 0 10px;color:#b8e8ef}#owner-daily .daily-schedule.is-due h3{color:#ffd48c}#owner-daily .daily-table-wrap{overflow-x:auto;border:1px solid #3b5065;border-radius:9px}#owner-daily table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:left;font-size:15px}#owner-daily th{font-weight:normal;color:#b7c8d8;background:#142131;font-size:13px}#owner-daily th,#owner-daily td{padding:10px 14px;vertical-align:middle}#owner-daily tbody tr+tr{border-top:1px solid #35495d}#owner-daily th:nth-child(1){width:43%}#owner-daily th:nth-child(2){width:25%}#owner-daily th:nth-child(3){width:10%}#owner-daily th:nth-child(4){width:110px}#owner-daily td strong{display:block;color:#fff;font-size:16px}#owner-daily .daily-product-title{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#bdcddd;font-size:13px;margin-top:3px}#owner-daily td small{display:block;color:#9db3c7;font-size:12px}#owner-daily .daily-date{white-space:nowrap}#owner-daily td button{font-size:14px;margin:0;white-space:nowrap;padding:7px 10px}#owner-daily .daily-empty{color:#a9bdd0;font-size:14px}#owner-daily .daily-workspace[hidden]{display:none}#owner-daily>details{margin-top:14px;font-size:14px}#owner-daily>details summary{cursor:pointer;color:#b7c8d8}@media(max-width:640px){#owner-daily th,#owner-daily td{padding:8px}#owner-daily th:nth-child(1){width:33%}#owner-daily th:nth-child(2){width:29%}#owner-daily th:nth-child(4){width:90px}#owner-daily td button{font-size:12px;padding:6px}#owner-daily td strong{font-size:14px}}';
  scheduleStyle.textContent+='#owner-daily .daily-optional{margin:16px 0;border-block:1px solid #35495d;padding:12px 0}#owner-daily .daily-optional summary{font-size:17px;color:#89e5f7;font-weight:600}#owner-daily .daily-choice{display:grid;grid-template-columns:8em minmax(0,1fr) auto;align-items:center;gap:12px;padding:6px 2px}#owner-daily .daily-choice span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#cbdbed}#owner-daily .daily-choice button{font-size:14px;margin:0}#owner-daily .daily-sold{margin:10px 0 18px}#owner-daily .daily-sold summary{color:#f8cf82;font-weight:bold}@media(max-width:650px){#owner-daily .daily-choice{grid-template-columns:1fr auto}#owner-daily .daily-choice span{grid-column:1/-1;grid-row:2}}';
  window.addEventListener('ry132-owner-work-rendered', () => {mount();if (opened) render();});
  window.addEventListener('ry-durable-external', async (e) => {e = e.detail;if (e.key === SharedShopsCsv.KEY) {await refreshCatalog();return;}if (e.key === D.KEY) {raw = DB.getItem(D.KEY);try {state = raw ? JSON.parse(raw) : D.empty();active = null;render();} catch {status.textContent = '候補データを再読み込みしてください';}}});
  await refreshCatalog();await syncCompleted();await window.RY132OwnerWork?.refresh();window.addEventListener('shared-csv-updated', async () => {await refreshCatalog();await syncCompleted();await window.RY132OwnerWork?.refresh();if (opened) render();});window.addEventListener('focus', async () => {await refreshCatalog();});updateButton();render();
  window.OwnerDailyInbox?.start({D,db:DB,getState:()=>state,context:getContext,save,changed:()=>{updateButton();if(!opened)render();}});
})();
