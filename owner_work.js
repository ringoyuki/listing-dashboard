(async () => {'use strict';await RYDurableStorage.ready;const DB = RYDurableStorage;await (window.OwnerEntryReady || Promise.resolve());const key = 'ry_owner_results_v1',N = NormalSales,$ = (id) => document.getElementById(id);let raw = DB.getItem(key),data = raw ? JSON.parse(raw) : {};const label = (r) => r === 'OWNER' ? 'オーナー' : r + 'さん';const historyPanel = $('results').closest('details');
  const tip=document.createElement('p');tip.className='muted';
  tip.textContent='ここでは結果JSON・指示JSON・まとめJSONを読み込みます。ご自身のピンポイント追加JSONは、②「オーナーの作業を開く」から上部のJSONボタンで読み込んでください。';
  $('files').before(tip);
  let historyDirty = true;
  historyPanel?.addEventListener('toggle', () => {if (historyPanel.open && historyDirty) render();});
  function render() {historyDirty = true;if (historyPanel && !historyPanel.open) return;historyDirty = false;$('results').replaceChildren();for (const role of ['A', 'B']) {if (!Object.values(data).some((v) => v.file.assignee === role)) {const missing = document.createElement('p');missing.textContent = role + 'さん：結果未取込';$('results').append(missing);}}for (const v of Object.values(data)) {const s = N.replay(v.file, v.events),box = document.createElement('section');const h = document.createElement('h3');h.textContent = label(v.file.assignee) + '／受付 ' + v.file.receiptId;box.append(h);const progress = N.progress(s),replen = RYReplenish.summary(v),summary = document.createElement('p');
      if (!v.receivedAt) {summary.textContent = '結果未受領：完了・補充判定はまだ行いません。';} else
      {
        const rows = N.due(s, Date.now()),open = rows.filter((j) => N.progress({ items: [j] }).completed === 0);
        const today = open.filter((j) => ['inspect', 'price', 'sale', 'list', 'restore', 'announce'].includes(j.task)).length;
        const waiting = open.filter((j) => j.task === 'wait').length,held = s.items.filter((j) => j.stage === 'hold' && j.reason !== 'Shops在庫なし').length;
        const sold = s.items.filter((j) => j.stage === 'sold').length,owner = s.items.filter((j) => j.stage === 'owner').length;
        summary.textContent = '初回処理済み ' + replen.first + ' / ' + replen.total + '販路（今回の補充判定 ' + replen.newFirst + '）／スタッフ完了 ' + progress.completed + ' / ' + progress.total + '作業（売却 ' + sold + '・オーナー引渡し ' + owner + 'を含む）／本日期限到来 ' + today + '／期限待ち ' + waiting + '／保留 ' + held;
        const replenish = document.createElement('p');replenish.textContent = v.closedBy ? '旧受付終了：' + v.closedBy : v.file.assignee === 'OWNER' ? 'オーナーは補充対象外' : replen.notify ? '次回JSON補充が必要（この配布回の通知）' : '新たな初回処理150販路まで ' + Math.max(0, 150 - replen.newFirst) + '販路';box.append(replenish);const candidates = s.items.filter((j) => j.countsKnown && j.stage !== 'sold' && j.stage !== 'hold' && N.progress({ items: [j] }).completed && (j.saleCount >= 2 || j.priceCount >= 2));
        const center = document.createElement('p');center.textContent = '販路別終了の参考 ' + new Set(candidates.map((j) => j.productId)).size + '商品（' + candidates.length + '販路）。正式な商品単位判定は下の連携欄で行います';box.append(center);
        if (candidates.length) {const details = document.createElement('details'),title = document.createElement('summary');title.textContent = '対象商品を見る';details.append(title);for (const j of candidates) {const line = document.createElement('p');line.textContent = j.code + '／' + { mercari: 'メルカリ', rakuma: 'ラクマ', yahoo_flea: 'Yahoo!フリマ' }[j.platform];details.append(line);}box.append(details);}
      }
      box.append(summary);const time = document.createElement('p');time.textContent = v.receivedAt ? '最終結果保存日時 ' + v.exportedAt + '／取込 ' + v.receivedAt : '指示のみ登録。結果は未受領です。';box.append(time);$('results').append(box);}}$('files').onchange = async () => {const messages = [];const list = [];for (const f of $('files').files) {try {list.push({ name: f.name, x: JSON.parse(await f.text()) });} catch (e) {messages.push(f.name + '：読込失敗');}}list.sort((a, b) => (a.x.type === 'instruction' ? 0 : 1) - (b.x.type === 'instruction' ? 0 : 1));for (const { name, x } of list) {try {if (x.format === 'ry-owner-bundle-v1') {if (!x.records || Array.isArray(x.records)) throw Error('まとめJSONの形式が違います');await window.RYOwner.save(OwnerBundle.merge(data, x.records));messages.push('オーナー用JSONを読み込みました。担当情報と履歴を更新しました');continue;}if (x.format==='ry-staff-pin-v3') throw Error(x.assignee==='OWNER'?'②「オーナーの作業を開く」で上部のJSONボタンから追加してください。':'ご本人の作業画面から追加してください。ここでは作業後の結果JSONを読み込みます。');if (!N.filenameMatches(x, name)) throw Error('ファイル名が一致しません');const id = x.receiptId,old = data[id];let next;if (x.type === 'instruction') {N.instruction(x);if (old && JSON.stringify(old.file) !== JSON.stringify(x)) throw Error('登録済み指示と異なります');next = old || { file: x, events: [] };} else {if (!old) throw Error('この受付の指示JSONを先に読み込んでください');const got = RYReplenish.receive(old, x, name);next = { ...old, events: got.events, receivedAt: new Date().toISOString(), exportedAt: x.exportedAt };if (got.duplicate) messages.push(label(x.assignee) + '：同じ結果は二重処理しません');}if (DB.getItem(key) !== raw) throw Error('別の画面で更新されました。再読込してください');if (!next.noticeCountedIds && RYReplenish.summary(next).notify) next.noticeCountedIds = RYReplenish.processed(next.file, next.events);const all = RYReplenish.linkReceipt(data, x.type === 'instruction' ? x : next.file, next),out = JSON.stringify(all);await DB.setItem(key, out, raw);if (DB.getItem(key) !== out) throw Error('保存読戻し不一致');raw = out;data = all;messages.push(label(x.assignee) + '：読込・保存確認済み');} catch (e) {if (data[x.receiptId]?.closedBy) {const conflicts = JSON.parse(DB.getItem('ry_owner_conflicts_v1') || '[]');conflicts.push({ receiptId: x.receiptId, name, error: e.message, result: x, at: new Date().toISOString() });await DB.setItem('ry_owner_conflicts_v1', JSON.stringify(conflicts), DB.getItem('ry_owner_conflicts_v1'));}messages.push(name + '：' + e.message);}}$('message').textContent = messages.join('／');render();window.refreshReplenishment?.();window.dispatchEvent(new Event('owner-records-updated'));};window.RYOwner = { get: () => data, save: async (all) => {if (DB.getItem(key) !== raw) throw Error('別画面の更新があります。再読込してください');const out = JSON.stringify(all);await DB.setItem(key, out, raw);if (DB.getItem(key) !== out) throw Error('保存読戻し不一致');raw = out;data = all;render();} };{let changed = false;const all = { ...data };for (const [id, r] of Object.entries(all)) {if (!r.closedBy && !r.noticeCountedIds && RYReplenish.summary(r).notify) {all[id] = { ...r, noticeCountedIds: RYReplenish.processed(r.file, r.events) };changed = true;}}if (changed) await window.RYOwner.save(all);}render();window.dispatchEvent(new Event('ry-owner-ready'));})();

;(() => {
'use strict';
const host=document.querySelector('#overview')?.closest('section');
if(!host||document.querySelector('#reaction'))return;
const key='ry_owner_reaction_1',logKey=key+'_facts',box=document.createElement('section');
box.id='reaction';
box.innerHTML='<style>#reaction article{border-top:1px solid #496174;padding:14px 0;overflow-wrap:anywhere}#reaction b{color:#ffcb77}#reaction input,#reaction textarea{max-width:100%;box-sizing:border-box}#reaction small{display:block;color:#bad2dc;margin:6px 0}#reaction button{margin:5px}</style><h2>新規出品の反応｜個人メルカリ</h2><div id="rxStatus" role="status"></div><details id="rxImport"><summary>統計を更新する</summary>候補シートの「新規出品PDCA」で最新日の行をまとめてコピーし、ここに貼り付けます。A〜J列を使用。<br><input type="file" accept=".tsv,.txt" aria-label="統計ファイル"><br><textarea rows="3" aria-label="統計の貼り付け"></textarea><button>統計を反映</button></details><p>商品ページで販売中・現価格・他担当との重複・商談・セール予約・利益を確認。条件が違えば変更せず保留。記録はこの端末専用です。</p><div id="rxTasks"></div><details id="rxMore"><summary>その他の商品を検索</summary><input placeholder="商品名・商品ID"><div></div></details><button id="rxOut">検証用の実施記録を保存</button></section>';
host.after(box);
const jump=document.createElement('a');jump.className='button';jump.href='#reaction';jump.textContent='新規出品の反応 ↓';document.querySelector('a[href*="daily=1"]')?.before(jump);
const q=s=>box.querySelector(s),status=q('#rxStatus'),today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10);
let rows=[],raw='',logs={},original='';
function read(){
 raw=localStorage.getItem(key)||'[]';rows=JSON.parse(raw);
 original=localStorage.getItem(logKey)||'{}';logs=JSON.parse(original);
}
function add(el,tag,t){const n=document.createElement(tag);n.textContent=t;el.append(n);return n}
function card(el,r){
 const [stamp,id,title,start,p,v,l,code,plan,why]=r,art=add(el,'article',''),age=Math.max(0,Math.floor((Date.parse(stamp.replace(' ','T')+':00:00+09:00')-Date.parse(start))/3600000));
 const a=add(art,id?'a':'span',(code?code+' ｜ ':'')+title+(id?' ↗':''));
 if(id){a.href='https://jp.mercari.com/item/'+id;a.target='_blank';a.rel='noopener noreferrer'}
 add(art,'small',(id?'出品から'+(age<1?'1時間未満':age<24?age+'時間':Math.floor(age/24)+'日 '+age%24+'時間')+' ｜ '+Number(p).toLocaleString()+'円 ｜ ':'')+'閲覧 '+v+' ｜ いいね '+l+(+v?'（'+(100*l/v).toFixed(1)+'%）':''));
 if(!plan){if(why)add(art,'span',why);return}
 const k=stamp.slice(0,10)+'/'+id,price=plan==='100円'?p-100:plan==='維持'?+p:Math.floor(p*(100-parseInt(plan))/100);
 if(logs[k]){add(art,'b','記録済み ｜ '+logs[k].result);return}
 if(stamp.slice(0,10)!==today()||Object.values(logs).some(f=>f.id===id&&f.changed)){add(art,'b','再確認待ち ｜ 古い統計または変更履歴あり');return}
 add(art,'b',plan==='維持'?'価格維持':plan+'引き案 → '+price.toLocaleString()+'円');add(art,'div',why);
 function btn(t,fn){const b=add(art,'button',t);b.onclick=()=>{try{if((localStorage.getItem(key)||'[]')!==raw||(localStorage.getItem(logKey)||'{}')!==original||today()!==stamp.slice(0,10))throw Error('更新があります。再読み込みしてください');fn(b)}catch(e){alert(e.message)}}}
 if(plan!=='維持')btn('金額コピー',b=>navigator.clipboard.writeText(String(price)).then(()=>b.textContent='コピー済み・未記録').catch(()=>alert('コピーできませんでした')));
 function record(result,changed){
 if(!confirm(code+' '+result+' を記録しますか？'))return;
 const out=JSON.stringify({...logs,[k]:{id,code,stamp,p,v,l,plan,result,changed,at:new Date().toISOString()}});
 localStorage.setItem(logKey,out);if(localStorage.getItem(logKey)!==out)throw Error('記録を確認できません');render()
 }
 btn(plan==='維持'?'維持を記録':'価格変更済みを記録',()=>record(plan==='維持'?'維持':price+'円に変更',plan!=='維持'));
 btn('保留',()=>record('保留',false))
}
function more(){const el=q('#rxMore div');el.replaceChildren();if(!q('#rxMore').open)return;const s=q('#rxMore input').value.trim().toLowerCase();const hits=rows.filter(r=>!r[8]&&(r[1]+r[2]).toLowerCase().includes(s));let i=0;function next(){hits.slice(i,i+25).forEach(r=>card(el,r));i+=25;if(i<hits.length){const b=add(el,'button','さらに表示');b.onclick=()=>{b.remove();next()}}}next()}
function render(){read();const el=q('#rxTasks');el.replaceChildren();const chosen=rows.filter(r=>r[8]);status.textContent=rows.length?rows[0][0]+'時台の統計 ｜ '+rows.length+'件中 オーナー確認 '+chosen.length+'件':'統計未取込';q('#rxImport').open=!rows.length;chosen.sort((a,b)=>Number(a[8]==='維持')-Number(b[8]==='維持')).forEach(r=>card(el,r));more()}
q('#rxMore').ontoggle=more;q('#rxMore input').oninput=more;
q('#rxImport input').onchange=async e=>{const f=e.target.files[0];if(f){q('textarea').value=await f.text();q('#rxImport button').click();e.target.value=''}};
q('#rxImport button').onclick=()=>{try{
const lines=q('textarea').value.split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('取得時刻')).map(s=>s.split('\t').slice(0,10));
let map=new Map(),batch=[];
for(const r of lines){
 while(r.length<10)r.push('');
 const [stamp,id,t,d,p,v,l,c,a,w]=r;
 if(!/^\d{4}-\d\d-\d\d (0\d|1\d|2[0-3])$/.test(stamp)||stamp!==lines[0][0]||stamp.slice(0,10)>today()||!t||![l,v].every(n=>/^\d+$/.test(n))||(id&&(!/^m\d+$/.test(id)||!Number.isFinite(Date.parse(d))||!/^\d+$/.test(p)))||(a&&(!id||!c||!w||+p<500||!['維持','100円','5%','10%'].includes(a))))throw Error('列・日時・商品を確認してください');
 if(id&&map.has(id)){if(map.get(id)!==JSON.stringify(r))throw Error('同じ商品の値が不一致です');continue}
 if(id)map.set(id,JSON.stringify(r));batch.push(r)
}
if(!batch.length||!map.size||batch[0][0]<(rows[0]?.[0]||'')||(localStorage.getItem(key)||'[]')!==raw)throw Error('空・古い統計または別画面の更新です');
const out=JSON.stringify(batch);localStorage.setItem(key,out);if(localStorage.getItem(key)!==out)throw Error('保存失敗');q('textarea').value='';render()
}catch(e){status.textContent=e.message}};
q('#rxOut').onclick=()=>{read();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([original],{type:'application/json'}));a.download='個人メルカリ検証_'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
window.addEventListener('storage',e=>{if([key,logKey].includes(e.key))render()});render()
})();
