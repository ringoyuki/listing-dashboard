(async () => {'use strict';await RYDurableStorage.ready;const DB = RYDurableStorage;await (window.OwnerEntryReady || Promise.resolve());
  const q = new URL(location.href).searchParams;if (q.get('worker') !== 'OWNER' || q.get('owner') === '1' || q.get('normal') !== '1') return;
  if (!window.RY132OwnerWork) await new Promise((r) => window.addEventListener('ry132-owner-api-ready', r, { once: true }));
  const D = OwnerDaily;let raw = DB.getItem(D.KEY),state,opened = q.get('daily') === '1',active = null,reviewKey = null;
  try {state = raw ? JSON.parse(raw) : D.empty();if (state.format !== D.FORMAT) throw Error('形式不一致');} catch {return;}
  const el = (tag, text, parent) => {const n = document.createElement(tag);n.textContent = text || '';if (parent) parent.append(n);return n;};
  const section = el('section', '');section.id = 'owner-daily';section.hidden = !opened;
  document.getElementById('nav').before(section);
  const status = el('p', '', section);status.setAttribute('role', 'status');
  async function save(next) {if (DB.getItem(D.KEY) !== raw) throw Error('別画面で更新されました。再読み込みしてください');const out = JSON.stringify(next);await DB.setItem(D.KEY, out, raw);if (DB.getItem(D.KEY) !== out) throw Error('保存を確認できません');raw = out;state = next;}
  function button(text, fn, parent, disabled = false) {const b = el('button', text, parent);b.disabled = disabled;b.onclick = async () => {if (window.RY132Saving) return;window.RY132Saving = true;b.disabled = true;try {await fn(b);} catch (e) {status.textContent = e.message;status.style.color = '#ffb4b4';} finally {window.RY132Saving = false;if (b.isConnected) b.disabled = disabled;}};return b;}
  function link(text, url, p) {const a = el('a', text, p);a.href = url;a.target = '_blank';a.rel = 'noopener noreferrer';a.className = 'daily-link';return a;}
  function copy(text, label, p, disabled) {return button(label, async (b) => {await navigator.clipboard.writeText(text);const old = b.textContent;b.textContent = '✓ コピーしました';b.classList.remove('daily-flash');void b.offsetWidth;b.classList.add('daily-flash');status.textContent = 'コピーしました。商品の価格変更・投稿は商品ページで行ってください。';setTimeout(() => {if (b.isConnected) b.textContent = old;}, 1100);}, p, disabled);}
  let sharedCatalog = null,sharedDay = null,sharedRevision = null;
  async function refreshCatalog() {try {const r = await SharedShopsCsv.read();if (!r || OwnerDaily.day(Date.parse(r.importedAt)) !== OwnerDaily.day(Date.now())) {sharedCatalog = null;sharedDay = null;return;}if (r.revision !== sharedRevision) {sharedCatalog = SingleWork.csv(SingleWork.empty(), r.text, r.name, Date.now()).catalog;sharedRevision = r.revision;}sharedDay = OwnerDaily.day(Date.parse(r.importedAt));} catch {sharedCatalog = null;sharedDay = null;}}
  function getContext() {const c = window.RY132OwnerWork?.context() || { records: [], catalog: [] };return sharedCatalog ? { ...c, catalog: sharedCatalog, csvDay: sharedDay } : c;}
  function rows() {return D.queue(state);}
  function linked(r, context = getContext()) {return context.records.filter((x) => x.role === 'OWNER').flatMap((x) => x.items).find((j) => j.pinpointKey === r.key);}
  let syncing = false,syncError = '';
  async function syncCompleted() {if (syncing) return;syncing = true;syncError = '';try {for (const r of rows().filter((r) => r.completed)) {try {await window.RY132OwnerWork.linkPinpoint(r, getContext().catalog);} catch (e) {syncError = r.c.code + '：終了予定の登録待ち — ' + e.message;break;}}} finally {syncing = false;}}
  async function undo(r) {await window.RY132OwnerWork.cancelPinpoint(r.key);await save(D.markDone(state, r.key, false));reviewKey = null;active = r;await window.RY132OwnerWork.refresh();render();}
  async function openNormal(id) {opened = false;section.hidden = true;document.getElementById('nav').hidden = false;document.querySelector('.layout').hidden = false;document.querySelector('footer').hidden = false;await window.RY132OwnerWork.open(id);mount();}

  function toggle() {opened = !opened;section.hidden = !opened;document.getElementById('nav').hidden = opened;document.querySelector('.layout').hidden = opened;document.querySelector('footer').hidden = opened;updateButton();if (opened) render();}
  function updateButton() {const tools = document.getElementById('tools');if (!tools) return;let b = document.getElementById('daily-open');if (!b) {b = button('', toggle, tools);b.id = 'daily-open';b.style.cssText = 'background:#75511c;border-color:#f2c879;font-weight:bold';}const count = rows().filter((r) => !r.completed).length;b.textContent = opened ? '通常作業へ戻る' : 'ピンポイントセール' + (count ? '（' + count + '件）' : '');b.setAttribute('aria-expanded', String(opened));}
  function mount() {updateButton();section.hidden = !opened;if (opened) {document.getElementById('nav').hidden = true;document.querySelector('.layout').hidden = true;document.querySelector('footer').hidden = true;}}
  function render() {
    section.replaceChildren();el('h2', 'ピンポイントセール｜オーナー専用', section);el('p', '未実施は翌日も残ります。古い候補から順に進められます。', section);section.append(status);status.textContent = syncError;if (syncError) status.style.color = '#ffb4b4';
    const all = rows(),pending = all.filter((r) => !r.completed),done = all.filter((r) => r.completed),today = D.day(Date.now());
    active = reviewKey && done.find((r) => r.key === reviewKey) || pending.find((r) => r.key === active?.key) || pending[0] || null;
    el('p', '未実施 ' + pending.length + '件 ／ 今日追加 ' + all.filter((r) => r.date === today).length + '件', section);
    const context = getContext(),follow = done.map((r) => ({ r, j: linked(r, context) })).filter((x) => x.j?.stage === 'active');
    if (follow.length) {const area = el('div', '', section);el('strong', 'セール中・終了予定（' + follow.length + '件）', area);el('p', 'ピンポイントセールは終了前日に告知、終了翌朝に終了処理です。対象日は通常作業の一覧にも表示されます。', area);for (const { r, j } of follow) {const notice=NormalSales.pinpointNoticeDate(j),expired=Date.now()>=Date.parse(j.endAt),label=expired?'終了・価格復帰':(j.announced?'告知済み':j.rescheduledSale?'変更後のコメント投稿':today===notice?'本日：終了前日コメント':today>notice?'前日告知未実施（終了日維持）':notice+' 終了前日告知')+' ／ '+D.day(Date.parse(j.endAt))+' 終了処理';button(r.c.code + ' ／ ' + label, async () => await openNormal(j.id), area);}}
    const prev = done.slice().sort((a, b) => a.completed.at.localeCompare(b.completed.at)).at(-1);if (prev) button('一つ前の作業に戻る', () => {reviewKey = prev.key;active = prev;render();}, section);
    if (!pending.length) el('p', '未実施の候補はありません。新しい候補が届いたら追加します。', section);
    const workspace = el('div', '', section);workspace.className = 'daily-workspace';const cards = el('div', '', workspace);cards.className = 'daily-tabs';cards.setAttribute('aria-label', '未実施の商品一覧');
    for (const r of pending) {const b = button('', () => {reviewKey = null;active = r;render();}, cards);el('strong', r.c.code, b);el('span', r.c.title, b);el('small', r.date + ' ／ 未実施', b);b.setAttribute('aria-pressed', String(active?.key === r.key));}
    if (active) card(active, workspace, context);
    if (done.length) {const details = el('details', '', section);el('summary', '実施済み（' + done.length + '件）', details);for (const r of done.slice().reverse()) {const line = el('div', r.date + ' ' + r.c.code + ' ', details);button('未実施へ戻す', async () => await undo(r), line);}}
    const intake = el('details', '', section);el('summary', '候補の受け取り', intake);el('p', '毎朝の取り込み用。普段は操作不要です。', intake);
    const input = el('textarea', '', intake);input.setAttribute('aria-label', '今日の候補データ');input.rows = 3;input.style.width = '95%';
    button('候補を受け取る', async () => {const feed = JSON.parse(input.value);const before = rows().length;await save(D.merge(state, feed));active = null;render();status.textContent = '受け取り・保存確認済み。新規 ' + (rows().length - before) + '件（重複は追加しません）。';updateButton();}, intake);
    button('候補と下書きを保存', () => {const a = document.createElement('a');a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));a.download = 'オーナー候補_' + D.day(Date.now()) + '.json';a.click();setTimeout(() => URL.revokeObjectURL(a.href), 1000);}, intake);
    mount();
  }
  function card(r, parent, context) {
    const { c, date } = r,now = Date.now(),p = D.proposal(c, context, now),key = date + ':' + c.listingId,stored = state.drafts[key];
    const box = el('article', '', parent);box.className = 'daily-card';el('h3', c.code + '｜' + c.title, box);
    const links = el('div', '', box);link('Shops管理画面 ↗', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(c.shopProductId), links);link('登録済み商品ページ ↗', c.url, links);
    el('p', '個人メルカリ ' + c.currentPrice.toLocaleString() + '円 ／ いいね ' + c.likes + '件', box);
    el('small', '候補 ' + date + ' ／ 確認 ' + new Date(c.checkedAt).toLocaleString('ja-JP'), box);
    if (r.completed) {const rec = r.completed,plan = state.drafts[key];el('h3', '実施済みの記録', box);el('p', '開始時の記録：価格 ' + Number(rec.price || plan?.price || 0).toLocaleString() + '円 ／ 終了 ' + (rec.endDate || plan?.endDate || '未記録') + ' 24時', box);el('p', '保存 ' + new Date(rec.at).toLocaleString('ja-JP'), box);const j = linked(r, context);if (j) {el('p', '終了予定は通常作業に連動しています。終了前日の告知、終了後の価格復帰・コメント削除はこちらで行います。', box);button('終了予定・通常作業を開く', async () => await openNormal(j.id), box);} else el('p', syncError || '終了予定を登録中です。', box);button('記録を取り消してやり直す', async () => await undo(r), box);return;}
    const why = el('details', '', box);el('summary', '選んだ理由', why);el('p', c.reason, why);link('候補シート ↗', r.source, why);
    if (p.j) button('この商品の通常作業を開く', async () => await openNormal(p.j.id), box);
    if (D.day(Date.parse(c.checkedAt)) !== D.day(now)) {
      const check = el('div', '', box);el('p', '商品ページを開いて、現在価格・いいねを確認してください。', check);
      const pl = el('label', '現在価格（円）', check),pr = el('input', '', pl);pr.type = 'number';pr.value = c.currentPrice;pr.setAttribute('aria-label', '再確認の現在価格');
      const ll = el('label', 'いいね数', check),lk = el('input', '', ll);lk.type = 'number';lk.value = c.likes;lk.setAttribute('aria-label', '再確認のいいね数');
      button('販売中・商談なしを確認して保存', async () => {await save(D.reconfirm(state, key, Number(pr.value), Number(lk.value)));render();status.textContent = '現在価格を保存しました。期限切れの下書きは新しい終了日の案に更新しました。';}, check);
    }
    if (p.blocked) {el('p', p.blocked, box).style.color = '#ffb4b4';return;}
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
    for (const field of [amount, end]) field.addEventListener('input', () => {for (const b of controls.querySelectorAll('button')) b.disabled = true;status.textContent = '金額・期限を保存すると、コピーする文面も更新されます。';});
    el('p', '価格変更・コメント投稿が終わったら、下のボタンで次の商品へ進みます。', box).className = 'daily-note';
    button('実施済みを保存して次へ', async () => {const d = { price: Number(amount.value), endDate: end.value, round: p.round || 0 };const pending = rows().filter((x) => !x.completed),i = pending.findIndex((x) => x.key === r.key);await save(D.finish(state, key, d));await syncCompleted();await window.RY132OwnerWork.refresh();reviewKey = null;active = pending[i + 1] || pending.find((x) => x.key !== r.key) || null;render();status.textContent = syncError || c.code + ' を実施済みに保存し、終了予定を通常作業へ登録しました。';section.scrollIntoView({ block: 'start' });}, box).className = 'daily-finish';
    const preview = el('details', '', box);el('summary', 'コメントを見る', preview);el('pre', text, preview).style.cssText = 'white-space:pre-wrap;font:inherit;overflow-wrap:anywhere';
    el('p', '実施前に、現在価格・過去のセール回数・商談の有無を商品ページと通常作業で確認してください。コメントは上の価格へ変更した後に投稿します。', box).className = 'daily-note';
    el('small', '実施済みを保存すると、終了前日の告知と、終了後の価格復帰・コメント削除が通常作業に登録されます。', box);
  }
  const style = el('style', '', document.head);style.textContent = '.layout[hidden]{display:none!important}#owner-daily h2{margin:0;font-size:23px}#owner-daily h3{margin:12px 0}#owner-daily .daily-tabs{display:flex;gap:8px;flex-wrap:wrap}#owner-daily .daily-tabs button{flex:1;min-width:170px;text-align:left;background:#30445b}#owner-daily .daily-tabs button[aria-pressed=true]{border:2px solid #f2c879}#owner-daily .daily-card{border-top:1px solid #526174;margin-top:14px;padding-top:8px}#owner-daily .daily-link{display:inline-block;padding:9px 13px;margin:6px 8px 6px 0;background:#123b2c;color:#fff;border:1px solid #648b75;border-radius:6px;text-decoration:none}#owner-daily .daily-fields{display:flex;flex-wrap:wrap;align-items:end;gap:8px}#owner-daily input{display:block;box-sizing:border-box;width:190px;background:#fff;color:#111}#owner-daily .daily-note{color:#ffd48c;font-size:14px}#owner-daily .daily-actions button{display:inline-block;background:#21844c}#owner-daily details{margin:10px 0}#owner-daily .daily-flash{animation:daily-copy .5s ease-out}@keyframes daily-copy{0%{box-shadow:0 0 0 4px #b9f6c9;background:#55bc7d}100%{box-shadow:0 0 0 0 transparent}}';
  style.textContent += '#owner-daily .daily-workspace{display:grid;grid-template-columns:300px minmax(0,1fr);gap:20px;align-items:start}#owner-daily .daily-tabs{display:flex;flex-direction:column;flex-wrap:nowrap;max-height:72vh;overflow:auto;padding:16px;background:#172535;border-radius:12px}#owner-daily .daily-tabs button{flex:none;width:100%;min-width:0;margin:0 0 6px;box-sizing:border-box}#owner-daily .daily-tabs strong,#owner-daily .daily-tabs span,#owner-daily .daily-tabs small{display:block}#owner-daily .daily-tabs span{font-size:14px;margin:5px 0}#owner-daily .daily-tabs small{font-size:12px}#owner-daily .daily-tabs button[aria-pressed=true]{background:#197287;border-color:#87e8ff}#owner-daily .daily-card{border:0;margin:0;padding:20px;min-width:0;background:#172535;border-radius:12px}#owner-daily .daily-finish{background:#21844c;font-size:18px;font-weight:bold;margin:10px 0}#owner-daily .daily-fields input{max-width:100%}@media(max-width:760px){#owner-daily .daily-workspace{grid-template-columns:1fr}#owner-daily .daily-tabs{max-height:220px}}';
  window.addEventListener('ry132-owner-work-rendered', () => {mount();if (opened) render();});
  window.addEventListener('ry-durable-external', (e) => {e = e.detail;if (e.key === D.KEY) {raw = DB.getItem(D.KEY);try {state = raw ? JSON.parse(raw) : D.empty();active = null;render();} catch {status.textContent = '候補データを再読み込みしてください';}}});
  await refreshCatalog();await syncCompleted();await window.RY132OwnerWork?.refresh();window.addEventListener('shared-csv-updated', async () => {await refreshCatalog();await syncCompleted();await window.RY132OwnerWork?.refresh();if (opened) render();});window.addEventListener('focus', async () => {await refreshCatalog();});updateButton();render();
  window.OwnerDailyInbox?.start({D,db:DB,getState:()=>state,context:getContext,save,changed:()=>{updateButton();if(!opened)render();}});
})();
