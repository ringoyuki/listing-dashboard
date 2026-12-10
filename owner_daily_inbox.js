/* Private PC inbox. Only the owner page can opt in; no marketplace actions. */
(function(root){'use strict';
const BASE='http://127.0.0.1:17321',ENABLED='ry_owner_inbox_enabled_v1';
function plan(D,state,packet,context,now=Date.now()){
 if(!packet||!/^[a-f0-9]{64}$/.test(packet.id))throw Error('候補の識別情報が不正です');
 const feed=D.validate(packet.feed,now);
 if(feed.requiresOwnerCoordination&&(!context?.coordinationReady||feed.items.some(c=>!context.ownerProductIds?.includes(c.shopProductId))))throw Error('担当情報の反映待ちです。候補は受取箱に保持しています');
 const old=state.inboxReceipts?.[packet.id];if(old)return {next:state,receipt:old};
 if(!Array.isArray(context?.records)||!context.records.some(r=>r.role==='OWNER'))throw Error('オーナーの作業履歴を読み込んでから自動受取します');
 const next=JSON.parse(JSON.stringify(state)),items=[],skipped=[];
 const seen=next.batches.flatMap(b=>b.feed.items);
 const same=(a,b)=>a.code===b.code||a.shopProductId===b.shopProductId||a.listingId===b.listingId;
 for(const c of feed.items){
  const assigned=context.records.find(r=>r.role!=='OWNER'&&r.items.some(j=>j.code===c.code||j.productId===c.shopProductId||D.itemId(j.url)===c.listingId));
  const h=D.history(c,context,now);
  const reason=assigned&&!context.ownerProductIds?.includes(c.shopProductId)?assigned.role+'さん担当':seen.some(x=>same(c,x))?'受取済み':c.status!=='available'?'販売中ではありません':context.ownerProductIds?.includes(c.shopProductId)?'':h.blocked||'';
  if(reason)skipped.push({code:c.code,reason});else items.push(c);
 }
 if(items.length){
  if(next.batches.some(b=>b.date===feed.date))throw Error('同日の別候補が保存済みです。上書きせず受取箱に残しました');
  const merged=D.merge(next,{...feed,items},now);next.batches=merged.batches;
 }
 const receipt={id:packet.id,date:feed.date,at:new Date(now).toISOString(),imported:items.map(c=>c.code),skipped};
 next.inboxReceipts={...next.inboxReceipts,[packet.id]:receipt};return {next,receipt};
}
function start(api){
 const q=new URL(location.href).searchParams;
 if(q.get('worker')!=='OWNER'||q.get('normal')!=='1'||q.get('owner')==='1')return;
 let busy=false,enabled=false;try{enabled=localStorage.getItem(ENABLED)==='1';}catch{}
 const line=document.createElement('div');line.id='daily-inbox-status';line.style.cssText='font-size:14px;margin:8px 0';
 const note=document.createElement('span'),button=document.createElement('button');button.textContent='候補の自動受取を接続';
 line.append(note,button);document.querySelector('header').append(line);
 note.textContent=enabled?'候補の自動受取：接続待ち':'候補の自動受取：初回だけ接続してください。';
 async function request(path,options={}){
  const r=await fetch(BASE+path,{mode:'cors',credentials:'omit',cache:'no-store',targetAddressSpace:'loopback',signal:AbortSignal.timeout(5000),...options});
  if(!r.ok)throw Error('受取箱に接続できません');return r.json();
 }
 async function poll(manual=false){
  if(busy||window.RY132Saving||(!enabled&&!manual)||(!manual&&document.hidden))return;
  // Never replace a user's in-progress price/date/input editing with a render.
  if(!manual&&document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return;
  busy=true;button.disabled=true;
  try{
   const payload=await request('/v1/inbox?client=2');
   if(payload.protocol!=='ry-private-inbox-v1'||!Array.isArray(payload.packets))throw Error('受取箱の形式が違います');
   if(!enabled){localStorage.setItem(ENABLED,'1');if(localStorage.getItem(ENABLED)!=='1')throw Error('接続設定を保存できません');enabled=true;}
   let received=0,excluded=0;
   for(const packet of payload.packets){
    if(window.RY132Saving||document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))break;
    window.RY132Saving=true;
    try{
     await OwnerResponsibility.prepare(packet.feed.items);await OwnerResponsibility.refresh();
     const base=api.context(),context={...base,...OwnerResponsibility.context([...base.records.flatMap(r=>r.items),...packet.feed.items])};
     const result=plan(api.D,api.getState(),packet,context);
     if(result.next!==api.getState())await api.save(result.next);
     // save() performs the durable readback; ACK is never sent before it succeeds.
     await request('/v1/receipt',{method:'POST',headers:{'Content-Type':'application/json','X-RY-Inbox':payload.token},body:JSON.stringify(result.receipt)});
     received+=result.receipt.imported.length;excluded+=result.receipt.skipped.length;
     api.changed();
    }finally{window.RY132Saving=false;}
   }
   note.textContent=received?'候補 '+received+'件を自動受取・保存確認済み。':excluded?'候補を確認しました。重複・対象外 '+excluded+'件は追加しません。':'候補の自動受取：接続済み';
   button.textContent='候補を再確認';
  }catch(e){
   note.textContent=e.name==='TypeError'||e.name==='TimeoutError'?'候補は受取箱に保持しています。PC内の受取箱への接続を確認してください。':e.message;
   button.textContent='候補の自動受取を接続';
  }finally{busy=false;button.disabled=false;}
 }
 button.onclick=()=>poll(true);
 const timer=setInterval(()=>poll(),60000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
 window.addEventListener('focus',()=>poll());poll();
}
const api={plan,start};if(typeof module!=='undefined')module.exports=api;else root.OwnerDailyInbox=api;
})(globalThis);
