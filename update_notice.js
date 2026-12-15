/* Update notice only: never reload automatically or modify work data. */
(()=>{'use strict';
const admin=location.pathname.endsWith('/owner-work.html');
const normal=location.pathname.endsWith('/single-work.html')&&new URL(location.href).searchParams.get('normal')==='1';
// The owner entry HTML can outlive a rules release. Check the engine actually
// executing in this document, with one existing periodic request per page.
const loaded=admin?(window.NormalSales?.release||'unknown'):document.currentScript.dataset.release;
const files=admin?document.getElementById('files'):null;
function guard(stale){
 if(files)files.disabled=stale;
 if(normal){
  const changed=!!window.ryNormalUpdateRequired!==stale;
  window.ryNormalUpdateRequired=stale;
  if(changed&&stale)window.dispatchEvent(new Event('ry-normal-update'));
 }
}
if(admin)guard(true);
const params=new URL(location.href).searchParams;
const scope=location.pathname+'|'+(params.get('worker')||'')+'|'+(params.get('owner')||'');
const key='ry_update_notice:'+scope,pending=key+':pending';
function read(k){try{return localStorage.getItem(k);}catch{return null;}}
function write(k,v){try{localStorage.setItem(k,v);}catch{}}
let banner;
function show(version){
 if(!version||version===loaded)return;
 guard(true);write(pending,version);
 if(banner)return;
 banner=document.createElement('div');banner.id='tool-update-notice';banner.setAttribute('role','status');
 banner.style.cssText='position:sticky;top:0;z-index:1000;background:#fff1b8;color:#422006;padding:10px 16px;font:600 15px/1.6 system-ui;border-bottom:2px solid #eab308;box-sizing:border-box;width:100%';
 const work=location.pathname.endsWith('/single-work.html');
 banner.textContent=work?'更新があります。作業済みなら再変更・再投稿せず実施記録だけを保存してください。新しい作業の前に「一時保存」→ 再読み込みをお願いします。':'ツールが更新されました。作業中のデータを保存してから、再読み込みしてください。';
 if(admin)banner.textContent='取込画面を更新してください。Ctrl＋Shift＋R で再読み込み後、結果JSONを選び直してください。';
 document.body.prepend(banner);
}
async function start(){
 await(window.OwnerEntryReady||Promise.resolve());
 if(performance.getEntriesByType('navigation')[0]?.type==='reload'&&read(pending)===loaded){write(key,loaded);try{localStorage.removeItem(pending);}catch{}}


 const assetList=doc=>Array.from(doc.querySelectorAll('script[src]')).map(s=>s.getAttribute('src')).filter(src=>src&&!/^(?:https?:)?\/\//.test(src)).join('|');
 const loadedAssets=assetList(document);
 let checking=false,last=0;
 async function check(){if(document.hidden||checking||Date.now()-last<60000)return;checking=true;last=Date.now();try{
 if(admin){
  const reply=await fetch('tool-release.json?update_check='+Date.now(),{cache:'no-store'});
  if(!reply.ok)throw Error('release');
  const version=(await reply.json()).version;
  if(!version)throw Error('version');
  if(version!==loaded)show(version);
  else {guard(false);if(banner){banner.remove();banner=null;}}
  return;
 }
 const page=await fetch(location.pathname+'?update_check='+Date.now(),{cache:'no-store'});
 if(page.ok){const doc=new DOMParser().parseFromString(await page.text(),'text/html'),v=doc.querySelector('script[data-release]')?.dataset.release,assets=assetList(doc);
 if(v&&(v!==loaded||assets!==loadedAssets))show(v!==loaded?v:'assets:'+assets);
 else if(v===loaded&&assets===loadedAssets&&banner){guard(false);banner.remove();banner=null;}}
 }catch{if(admin&&files?.disabled){
   show('unverified');
   if(banner)banner.textContent='取込画面の版を確認できません。接続を確認して再読み込みしてください。';
  }}finally{checking=false;}}

 setInterval(check,60000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);check();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();