(async()=>{'use strict';await(window.OwnerEntryReady||Promise.resolve());
const q=new URL(location.href).searchParams;if(q.get('worker')!=='OWNER'||q.get('owner')==='1'||q.get('normal')!=='1')return;
const D=OwnerDaily;let raw=localStorage.getItem(D.KEY),state,opened=q.get('daily')==='1',active=null;
try{state=raw?JSON.parse(raw):D.empty();if(state.format!==D.FORMAT)throw Error('形式不一致');}catch{return;}
const el=(tag,text,parent)=>{const n=document.createElement(tag);n.textContent=text||'';if(parent)parent.append(n);return n;};
const section=el('section','');section.id='owner-daily';section.hidden=!opened;
document.getElementById('nav').before(section);
const status=el('p','',section);status.setAttribute('role','status');
function save(next){if(localStorage.getItem(D.KEY)!==raw)throw Error('別画面で更新されました。再読み込みしてください');const out=JSON.stringify(next);localStorage.setItem(D.KEY,out);if(localStorage.getItem(D.KEY)!==out)throw Error('保存を確認できません');raw=out;state=next;}
function button(text,fn,parent,disabled=false){const b=el('button',text,parent);b.disabled=disabled;b.onclick=async()=>{try{await fn(b);}catch(e){status.textContent=e.message;status.style.color='#ffb4b4';}};return b;}
function link(text,url,p){const a=el('a',text,p);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.className='daily-link';return a;}
function copy(text,label,p,disabled){return button(label,async b=>{await navigator.clipboard.writeText(text);const old=b.textContent;b.textContent='✓ コピーしました';b.classList.remove('daily-flash');void b.offsetWidth;b.classList.add('daily-flash');status.textContent='コピーしました。商品の価格変更・投稿は商品ページで行ってください。';setTimeout(()=>{if(b.isConnected)b.textContent=old;},1100);},p,disabled);}
let sharedCatalog=null,sharedDay=null,sharedRevision=null;
async function refreshCatalog(){try{const r=await SharedShopsCsv.read();if(!r||OwnerDaily.day(Date.parse(r.importedAt))!==OwnerDaily.day(Date.now())){sharedCatalog=null;sharedDay=null;return;}if(r.revision!==sharedRevision){sharedCatalog=SingleWork.csv(SingleWork.empty(),r.text,r.name,Date.now()).catalog;sharedRevision=r.revision;}sharedDay=OwnerDaily.day(Date.parse(r.importedAt));}catch{sharedCatalog=null;sharedDay=null;}}
function getContext(){const c=window.RY132OwnerWork?.context()||{records:[],catalog:[]};return sharedCatalog?{...c,catalog:sharedCatalog,csvDay:sharedDay}:c;}
function rows(){return state.batches.flatMap(b=>b.visibleIds.map(id=>({c:b.feed.items.find(c=>c.listingId===id),date:b.date,source:b.feed.sourceUrl})));}
function toggle(){opened=!opened;section.hidden=!opened;document.getElementById('nav').hidden=opened;document.querySelector('.layout').hidden=opened;document.querySelector('footer').hidden=opened;updateButton();if(opened)render();}
function updateButton(){const tools=document.getElementById('tools');if(!tools)return;let b=document.getElementById('daily-open');if(!b){b=button('',toggle,tools);b.id='daily-open';b.style.cssText='background:#75511c;border-color:#f2c879;font-weight:bold';}const count=rows().filter(r=>r.date===D.day(Date.now())).length;b.textContent=opened?'通常作業へ戻る':'今日の3件'+(count?'（'+count+'件）':'');b.setAttribute('aria-expanded',String(opened));}
function mount(){updateButton();section.hidden=!opened;if(opened){document.getElementById('nav').hidden=true;document.querySelector('.layout').hidden=true;document.querySelector('footer').hidden=true;}}
function render(){
 section.replaceChildren();el('h2','今日の3件｜オーナー専用',section);el('p','Shopsで在庫を確認 → 商品ページで価格変更 → コメント投稿',section);section.append(status);status.textContent='';
 const all=rows(),today=D.day(Date.now()),todays=all.filter(r=>r.date===today),past=all.filter(r=>r.date!==today);
 if(!active)active=todays[0]||null;
 if(!todays.length)el('p','本日の新しい候補はまだありません。',section);
 const cards=el('div','',section);cards.className='daily-tabs';
 for(const r of todays)button(r.c.code+' '+r.c.title,()=>{active=r;render();},cards).setAttribute('aria-pressed',String(active?.date===r.date&&active.c.listingId===r.c.listingId));
 if(!active)active=todays[0]||null;
 if(active)card(active);
 if(past.length){const details=el('details','',section);el('summary','以前の候補（'+past.length+'件）',details);for(const r of past.slice().reverse())button(r.date+' '+r.c.code,()=>{active=r;render();},details);}
 const intake=el('details','',section);el('summary','候補の受け取り',intake);el('p','毎朝の取り込み用。普段は操作不要です。',intake);
 const input=el('textarea','',intake);input.setAttribute('aria-label','今日の候補データ');input.rows=3;input.style.width='95%';
 button('候補を受け取る',()=>{const feed=JSON.parse(input.value);const before=rows().length;save(D.merge(state,feed));active=null;render();status.textContent='受け取り・保存確認済み。新規 '+(rows().length-before)+'件（重複は追加しません）。';updateButton();},intake);
 button('候補と下書きを保存',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='オーナー候補_'+D.day(Date.now())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);},intake);
 mount();
}
function card(r){
 const {c,date}=r,now=Date.now(),context=getContext(),p=D.proposal(c,context,now),key=date+':'+c.listingId,stored=state.drafts[key];
 const box=el('article','',section);box.className='daily-card';el('h3',c.code+'｜'+c.title,box);
 const links=el('div','',box);link('Shops管理画面 ↗','https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/'+encodeURIComponent(c.shopProductId),links);link('登録済み商品ページ ↗',c.url,links);
 el('p','個人メルカリ '+c.currentPrice.toLocaleString()+'円 ／ いいね '+c.likes+'件',box);
 el('small','候補 '+date+' ／ 確認 '+new Date(c.checkedAt).toLocaleString('ja-JP'),box);
 const why=el('details','',box);el('summary','選んだ理由',why);el('p',c.reason,why);link('候補シート ↗',r.source,why);
 if(p.j)button('この商品の通常作業を開く',()=>{opened=false;section.hidden=true;window.RY132OwnerWork.open(p.j.id);document.getElementById('nav').hidden=false;document.querySelector('.layout').hidden=false;mount();},box);
 if(p.blocked){el('p',p.blocked,box).style.color='#ffb4b4';return;}
 const d=stored||{price:p.amount,endDate:p.endDate,confirmed:false,basePrice:c.currentPrice,confirmedDay:null};
 el('p',p.note,box).className='notice';
 const fields=el('div','',box);fields.className='daily-fields';
 const lab=el('label','今回の価格（円）',fields),amount=el('input','',lab);amount.type='number';amount.min='300';amount.max=String(c.currentPrice-1);amount.value=d.price;amount.setAttribute('aria-label','特別枠の価格');
 const dl=el('label','終了日（24時まで）',fields),end=el('input','',dl);end.type='date';end.value=d.endDate;end.min=D.day(now);end.setAttribute('aria-label','特別枠の終了日');
 const saveDraft=()=>{const next={price:Number(amount.value),endDate:end.value,basePrice:c.currentPrice,confirmed:false,confirmedDay:null};D.validateDraft(c,next);save({...state,drafts:{...state.drafts,[key]:next}});render();status.textContent='価格・期限の下書きを保存しました。コメントも更新しました。';};
 button('金額・期限を保存',saveDraft,fields);
 let text;try{text=D.comment(c,d,now);}catch(e){el('p',e.message+'。金額・期限を保存し直してください。',box).style.color='#ffb4b4';return;}
 const controls=el('div','',box);controls.className='daily-actions';
 copy(String(d.price),'金額 '+d.price.toLocaleString()+'円をコピー',controls,false);
 copy(text,'セールコメントをコピー',controls,false);
 for(const field of [amount,end])field.addEventListener('input',()=>{for(const b of controls.querySelectorAll('button'))b.disabled=true;status.textContent='金額・期限を保存すると、コピーする文面も更新されます。';});
 const preview=el('details','',box);el('summary','コメントを見る',preview);el('pre',text,preview).style.cssText='white-space:pre-wrap;font:inherit;overflow-wrap:anywhere';
 el('p','実施前に、現在価格・過去のセール回数・商談の有無を商品ページと通常作業で確認してください。コメントは上の価格へ変更した後に投稿します。',box).className='daily-note';
 el('small','コピーは実施記録になりません。終了後の作業を連動させるため、実施したら通常作業へ記録してください。未登録の商品はオーナー用入口から追加できます。',box);
}
const style=el('style','',document.head);style.textContent='.layout[hidden]{display:none!important}#owner-daily h2{margin:0;font-size:23px}#owner-daily h3{margin:12px 0}#owner-daily .daily-tabs{display:flex;gap:8px;flex-wrap:wrap}#owner-daily .daily-tabs button{flex:1;min-width:170px;text-align:left;background:#30445b}#owner-daily .daily-tabs button[aria-pressed=true]{border:2px solid #f2c879}#owner-daily .daily-card{border-top:1px solid #526174;margin-top:14px;padding-top:8px}#owner-daily .daily-link{display:inline-block;padding:9px 13px;margin:6px 8px 6px 0;background:#123b2c;color:#fff;border:1px solid #648b75;border-radius:6px;text-decoration:none}#owner-daily .daily-fields{display:flex;flex-wrap:wrap;align-items:end;gap:8px}#owner-daily input{display:block;box-sizing:border-box;width:190px;background:#fff;color:#111}#owner-daily .daily-note{color:#ffd48c;font-size:14px}#owner-daily .daily-actions button{display:inline-block;background:#21844c}#owner-daily details{margin:10px 0}#owner-daily .daily-flash{animation:daily-copy .5s ease-out}@keyframes daily-copy{0%{box-shadow:0 0 0 4px #b9f6c9;background:#55bc7d}100%{box-shadow:0 0 0 0 transparent}}';
window.addEventListener('ry132-owner-work-rendered',()=>{mount();if(opened)render();});
window.addEventListener('storage',e=>{if(e.key===D.KEY){raw=localStorage.getItem(D.KEY);try{state=raw?JSON.parse(raw):D.empty();active=null;render();}catch{status.textContent='候補データを再読み込みしてください';}}});
await refreshCatalog();window.addEventListener('shared-csv-updated',async()=>{await refreshCatalog();if(opened)render();});window.addEventListener('focus',async()=>{await refreshCatalog();if(opened)render();});updateButton();render();
})();
