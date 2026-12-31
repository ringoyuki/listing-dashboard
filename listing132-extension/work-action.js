(()=>{'use strict';
const NEW='ry132_new_listing_v1',KEY='ry132_mercari_action_v2:',host=document.createElement('div');host.id='ry132-work-action';const root=host.attachShadow({mode:'closed'});root.innerHTML='<style>:host{position:fixed;right:12px;top:160px;width:300px;z-index:2147483001;font:14px Arial;color:#183449}section{background:white;border:2px solid #16758a;border-radius:10px;padding:12px;max-height:75vh;overflow:auto}button{display:block;width:100%;margin:8px 0;padding:10px;background:#21844c;color:white;border:0;border-radius:5px;cursor:pointer}p{white-space:pre-wrap;font-size:12px}h3{font-size:15px}</style>';const box=document.createElement('section');root.append(box);globalThis.RY132PanelVisibility?.attach(host,root);document.documentElement.append(host);
const isTool=location.origin==='https://ringoyuki.github.io'&&location.pathname==='/listing-dashboard/single-work.html';let last='',contextSignature='',newSignature='';

const move=document.createElement('div');move.textContent='⠿ ここをつかんで移動';move.style.cssText='position:sticky;top:0;background:#e8f1f4;padding:9px;font-weight:bold;cursor:move;touch-action:none;user-select:none';root.insertBefore(move,box);let dragging;
move.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();const r=host.getBoundingClientRect();dragging={x:e.clientX,y:e.clientY,l:r.left,t:r.top};move.setPointerCapture(e.pointerId);});
move.addEventListener('pointermove',e=>{if(!dragging)return;host.style.right='auto';host.style.left=Math.max(0,Math.min(innerWidth-300,dragging.l+e.clientX-dragging.x))+'px';host.style.top=Math.max(0,Math.min(innerHeight-50,dragging.t+e.clientY-dragging.y))+'px';});
move.addEventListener('pointerup',()=>dragging=null);
window.addEventListener('resize',()=>{host.style.left='auto';host.style.right='12px';const r=host.getBoundingClientRect();host.style.top=Math.max(0,Math.min(r.top,innerHeight-50))+'px';});
const names={mercari:'メルカリ',rakuma:'ラクマ',yahoo_flea:'Yahoo!フリマ'};
function identity(value){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;let m;if(u.hostname==='jp.mercari.com'&&(m=u.pathname.match(/^\/(?:item|sell\/edit)\/(m\d+)\/?$/)))return {platform:'mercari',id:m[1]};if(u.hostname==='fril.jp'&&(m=u.pathname.match(/^\/item\/([a-f0-9]{32})\/edit\/?$/)))return {platform:'rakuma',id:m[1]};if(u.hostname==='item.fril.jp'&&(m=u.pathname.match(/^\/([a-f0-9]{32})\/?$/)))return {platform:'rakuma',id:m[1]};if(u.hostname==='paypayfleamarket.yahoo.co.jp'&&(m=u.pathname.match(/^\/item\/([a-zA-Z0-9]+)(?:\/edit)?\/?$/)))return {platform:'yahoo_flea',id:m[1]};return null;}catch{return null;}}
const jobKey=j=>KEY+(j.platform==='mercari'?j.id:j.platform+':'+j.id);
const signature=j=>JSON.stringify([j.code,j.id,j.day,j.actions]);let shown='',currentJob=null;
async function syncCopies(job){if(!job)return;const k='ry132_copy_receipt:'+job.id,r=(await chrome.storage.local.get(k))[k];if(!r||r.signature!==signature(job)||Date.now()-r.at>1800000)return;const action=job.actions[r.index];if(!action)return;for(const b of document.querySelectorAll('#detail button[data-copy-step]')){if((b.dataset.stepLabel||b.textContent)===action.label&&!b.dataset.copied){b.dataset.copied='1';b.classList.add('copy-selected');b.textContent='✓ '+action.label;document.dispatchEvent(new Event('ry132-copy-mark'));}}}

function button(label,text){const b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await navigator.clipboard.writeText(text);if(currentJob)await chrome.storage.local.set({['ry132_copy_receipt:'+currentJob.id]:{signature:signature(currentJob),index:currentJob.actions.findIndex(a=>a.label===label&&a.text===text),at:Date.now()}});b.textContent='✓ コピーしました';setTimeout(()=>b.textContent=label,1500);}catch{b.textContent='コピーできませんでした';}};box.append(b);}
function show(job){currentJob=job;const capture=!isTool&&document.getElementById('ry132-capture-test-host');if(capture&&capture.style.display!=='none'){capture.style.visibility='';window.dispatchEvent(new CustomEvent('ry132-work-data',{detail:job}));host.style.display='none';return;}const sig=JSON.stringify(job);if(sig===shown)return;shown=sig;box.replaceChildren();host.style.display=job?'':'none';if(!job)return;const h=document.createElement('h3');h.textContent=job.code+'／'+(names[job.platform]||'メルカリ')+(job.mode==='new'?'の新規出品':'の次の作業');box.append(h);for(const a of job.actions){button(a.label,a.text);const p=document.createElement('p');p.textContent=a.text;box.append(p);}const n=document.createElement('p');n.textContent=job.mode==='new'?'出品が終わったら、商品URLをコピーして作業ツールに入力してください。':'コピー後、対象欄へ貼り付けて確認してください。コピーは作業完了の記録ではありません。';box.append(n);}
// The normal list stays mounted behind the owner's pinpoint workspace.
// Only describe the active card here. Never publish its hidden neighbour's actions.
const dailySource=isTool?crypto.randomUUID():null;
const reqPrefix='ry132_daily_check:';
function readDailyPlan(card,code,id,shop){
 try{
  const controls=card.querySelector('.daily-actions'),data=JSON.parse(controls.dataset.ryPlan);
  if(!shop||data.code!==code||data.id!==id||data.shop!==shop||!Number.isSafeInteger(data.price)||
     data.price<300||!Number.isSafeInteger(data.base)||data.base<=data.price||
     data.price!==Number(card.querySelector('.daily-fields input[type=number]').value)||
     data.end!==card.querySelector('.daily-fields input[type=date]').value||
     !data.comment||data.comment!==card.querySelector('details pre').textContent||
     controls.querySelectorAll('button:enabled').length!==2||document.querySelector('#tool-update-notice'))return null;
  return data;
 }catch{return null;}
}
// Respond only from the tab that published this exact selection. No price or
// comment is written into the request. A missing or changed tab fails closed.
if(isTool)chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=='local')return;
 for(const [key,change] of Object.entries(changes)){
  const question=change.newValue;
  if(!key.startsWith(reqPrefix)||question?.source!==dailySource)continue;
  const nonce=key.slice(reqPrefix.length);
  if(!/^[a-f0-9-]{36}$/.test(nonce))continue;
  const panel=document.querySelector('#owner-daily:not([hidden])');
  const controls=panel?.querySelector('.daily-workspace:not([hidden]) .daily-card .daily-actions');
  function same(){
   const ref=panel&&!panel.hidden&&panel.isConnected&&pinpointContext(panel);
   return !!ref?.plan&&JSON.stringify(['pinpoint',{...ref,at:0}])===contextSignature;
  }
  async function reply(ok){
   try{
    const live=await chrome.storage.local.get([key,'ry132_selected_product_v1']);
    if(live[key]?.source!==dailySource)return;
    const ref=live.ry132_selected_product_v1;
    await chrome.storage.local.set({[key]:{ok:!!(ok&&ref?.source===dailySource&&ref.at===question.at&&same())}});
   }catch{}
  }
  if(!controls||!same()){reply(false);continue;}
  function checked(event){
   let response;try{response=JSON.parse(event.detail);}catch{return;}
   if(response?.nonce!==nonce)return;
   clearTimeout(timer);controls.removeEventListener('ry132-pin-copy-checked',checked);
   reply(response.ok===true);
  }
  const timer=setTimeout(()=>controls.removeEventListener('ry132-pin-copy-checked',checked),8000);
  controls.addEventListener('ry132-pin-copy-checked',checked);
  controls.dispatchEvent(new CustomEvent('ry132-check-pin-copy',{detail:nonce}));
 }
});
function pinpointContext(section){
 const cards=section.querySelectorAll('.daily-workspace:not([hidden]) .daily-card');
 if(cards.length!==1)return null;
 const card=cards[0],code=card.querySelector('h3')?.textContent.split('｜')[0].trim();
 const urls=[...card.querySelectorAll('a.daily-link')].map(a=>a.href);
 const listings=urls.map(identity).filter(t=>t?.platform==='mercari');
 if(!/^[A-D]\d+(?:_\d+)*$/.test(code||'')||listings.length!==1)return null;
 const shop=urls.map(url=>url.match(/^https:\/\/mercari-shops\.com\/seller\/shops\/[^/]+\/products\/([A-Za-z0-9]+)$/)?.[1]).find(Boolean);
 const phase=card.querySelector('strong')?.textContent==='売却済み・作業終了'?'sold':
   card.querySelectorAll('h3').length>1?'history':
   card.querySelector('.daily-finish:not(:disabled)')&&!card.querySelector('.daily-actions button:disabled')?'start':'check';
 return {mode:'pinpoint',platform:'mercari',id:listings[0].id,shop,code,phase,source:dailySource,plan:phase==='start'?readDailyPlan(card,code,listings[0].id,shop):null,at:Date.now()};
}
let stopped=false;async function refresh(){if(stopped)return;try{await refreshActive();}catch(e){if(/Extension context invalidated/i.test(String(e))){stopped=true;show(null);}}}
async function refreshActive(){
if(location.hostname==='paypayfleamarket-sec.yahoo.co.jp'&&/^\/item\/add\/?$/.test(location.pathname)&&/出品が完了しました/.test(document.body.innerText)){
 const sig='yahoo-listing-complete';if(shown===sig)return;shown=sig;currentJob=null;box.replaceChildren();host.style.display='';
 const h=document.createElement('h3');h.textContent='出品後の商品URLを確認';box.append(h);
 const p=document.createElement('p');p.textContent='商品名を押して商品を開き、URLをコピーして作業ツールに入力してください。';p.style.cssText='font-size:14px;line-height:1.7;font-weight:bold';box.append(p);
 const note=document.createElement('p');note.textContent='この完了画面のURLではなく、商品ページのURLを入力してください。';box.append(note);return;
}
if(isTool){
 // Selection is shared by all dashboard tabs. A tab refreshing behind the
 // product page must not replace the last selection made by the operator.
 if(document.hidden||!document.hasFocus())return;
 const daily=document.querySelector('#owner-daily:not([hidden])');
 if(daily&&new URL(location.href).searchParams.get('worker')==='OWNER'){
  const context=pinpointContext(daily);
  const cs=JSON.stringify(['pinpoint',context&&{...context,at:0}]);
  last='';show(null);
  if(cs!==contextSignature){
   contextSignature=cs;newSignature='null';
   await chrome.storage.local.set({ry132_selected_product_v1:context,[NEW]:null});
  }
  return;
 }
 const detail=document.querySelector('#detail');if(!detail)return;const search=detail.querySelector('.search-buttons');const next=[...detail.querySelectorAll('button')].find(b=>b.textContent==='次へ');if(search&&next&&next.parentElement!==search)search.append(next);
const heading=detail.querySelector('h2')?.textContent||'',code=heading.split('／')[0].trim();const platform={'メルカリ':'mercari','ラクマ':'rakuma','Yahoo!フリマ':'yahoo_flea'}[heading.split('／')[1]];const stat=detail.querySelector('a.product-direct[data-like-stamp]');const context=platform&&code?{code,platform,at:Date.now(),...(stat?{likeUrl:stat.href,likeStamp:stat.dataset.likeStamp,likeCount:stat.dataset.likeCount}:{})}:null;const cs=JSON.stringify(context&&{...context,at:0});if(cs!==contextSignature){contextSignature=cs;await chrome.storage.local.set({ry132_selected_product_v1:context});}const link=detail.querySelector('a.product-direct');const url=link?.href||'';const target=identity(url),id=target?.id;const actions=[];
for(const b of detail.querySelectorAll('button[data-copy-step]')){if(b.disabled)continue;const label=(b.dataset.stepLabel||b.textContent).replace(/^[①②③④⑤⑥⑦⑧]\s*/,'').replace(/^(?:✓\s*|次は\s*)/,''),price=label.match(/^(?:金額|元値)\s*([\d,]+)円をコピー$/);if(b.dataset.copyText)actions.push({label,text:b.dataset.copyText});else if(price)actions.push({label,text:price[1].replace(/,/g,'')});else if(b.nextElementSibling?.tagName==='DETAILS'){const text=b.nextElementSibling.querySelector('p')?.textContent;if(text)actions.push({label,text});}else if(label.startsWith('ブランドをコピー：'))actions.push({label,text:label.split('：').slice(1).join('：')});}
const creating=!!detail.querySelector('a.listing-open');const source=detail.querySelector('a.listing-open')?.href||'';const newJob=creating&&platform&&actions.length?{code,id:'new:'+platform+':'+code,platform,url:source,actions,mode:'new',createdAt:Date.now(),day:new Date().toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'})}:null;const newSig=JSON.stringify(newJob&&{...newJob,createdAt:0});if(newSig!==newSignature){newSignature=newSig;await chrome.storage.local.set({[NEW]:newJob});}if(newJob)await syncCopies(newJob);const job=target?.platform===platform&&id&&/^[A-D]\d+(?:_\d+)*$/.test(code)&&actions.length?{code,id,platform,url,actions,createdAt:Date.now(),day:new Date().toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'})}:null;if(job&&platform==='mercari'&&detail.dataset.saleContext){try{const c=JSON.parse(detail.dataset.saleContext);RY132SaleAI.validate(c);if(c.code===code&&c.listingId===id&&job.actions.some(a=>a.text===c.fallback))job.saleContext=c;}catch{}}const sig=JSON.stringify({id,job:job&&{...job,createdAt:0}});await syncCopies(job);if(sig===last)return;last=sig;show(job);if(target&&target.platform===platform)await chrome.storage.local.set({[jobKey(target)]:job});
}else{const target=identity(location.href);if(!target){const platform=((location.hostname==='paypayfleamarket-sec.yahoo.co.jp'&&/^\/item\/add\/?$/.test(location.pathname))||(location.hostname==='paypayfleamarket.yahoo.co.jp'&&/^\/sell\/?$/.test(location.pathname)))?'yahoo_flea':location.hostname==='fril.jp'&&/^\/item\/new\/?$/.test(location.pathname)&&document.querySelector('textarea')?'rakuma':null;const job=(await chrome.storage.local.get(NEW))[NEW];const texts=[...document.querySelectorAll('textarea')].map(e=>e.value||'').join('\n');const codes=texts.match(/[A-E]\d+(?:_\d+)*/g)||[];const valid=platform&&job?.platform===platform&&job.mode==='new'&&codes.length>0&&codes.every(code=>code===job.code)&&Date.now()-job.createdAt<1800000&&job.day===new Date().toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'});show(valid?job:null);return;}const info=await chrome.storage.local.get([jobKey(target),'ry132_selected_product_v1']);if(target.platform==='mercari'&&info.ry132_selected_product_v1?.mode==='pinpoint'){show(null);return;}const job=info[jobKey(target)];const valid=job&&job.id===target.id&&(job.platform||'mercari')===target.platform&&Date.now()-job.createdAt<1800000&&job.day===new Date().toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'});show(valid?job:null);}}
if(isTool)document.addEventListener('ry132-work-complete',async e=>{await chrome.storage.local.set({[NEW]:null});const target=identity(e.detail?.url);if(!target)return;await chrome.storage.local.set({[jobKey(target)]:null,['ry132_copy_receipt:'+target.id]:null});if(currentJob?.id===target.id&&currentJob.platform===target.platform)show(null);});

if(isTool){
 document.addEventListener('ry132-sale-context-ready',refresh);
 // Publish the current card before a new tab takes focus, even if the
 // preceding render is still inside the mutation observer's debounce.
 function onDailyLink(e){
  if(!e.isTrusted||!e.target.closest?.('#owner-daily:not([hidden]) .daily-card a.daily-link'))return;
  contextSignature='';refresh();
 }
 document.addEventListener('click',onDailyLink,true);
 document.addEventListener('auxclick',onDailyLink,true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.hasFocus()){contextSignature='';refresh();}});
}
let timer;new MutationObserver(rs=>{if(rs.every(r=>r.target===host||host.contains(r.target)))return;clearTimeout(timer);timer=setTimeout(refresh,250);}).observe(document.body,{subtree:true,childList:true,...(isTool?{attributes:true,attributeFilter:['hidden','disabled']}: {})});chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&Object.keys(changes).some(k=>k===NEW||(!isTool&&k==='ry132_selected_product_v1')||k.startsWith(KEY)||k.startsWith('ry132_copy_receipt:')))refresh();});document.addEventListener('input',()=>{if(!isTool){clearTimeout(timer);timer=setTimeout(refresh,250);}});window.addEventListener('focus',()=>{if(isTool)contextSignature='';refresh();});window.addEventListener('popstate',refresh);let route=location.href;setInterval(()=>{if(route!==location.href){route=location.href;refresh();}},500);if(!isTool)setInterval(refresh,30000);refresh();
})();