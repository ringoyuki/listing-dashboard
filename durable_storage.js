(function(root){'use strict';
if(root.RYDurableStorage)return;
const keys=new Set(['ry_owner_daily_candidates_v1','ry_shared_shops_csv_v1','ry_owner_results_v1','ry_owner_conflicts_v1','ry_normal_sales_v1','ry_normal_sales_v1_staff_A','ry_normal_sales_v1_staff_B','ry_normal_sales_v1_staff_OWNER','ry_normal_sales_v1_owner_A','ry_normal_sales_v1_owner_B','ry_normal_sales_v1_owner_OWNER']);
const cache=new Map(),SIGNAL='ry_durable_storage_signal_v1';let db,problem=null;
const conflict=()=>Error('別の画面で保存されました。入力内容を控えて再読み込みしてください。');
function tx(mode,run){return new Promise((resolve,reject)=>{const t=db.transaction(['values','backups'],mode);let result,error; t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error('保存処理が中断されました。変更は未保存です'));t.onerror=()=>{};try{run(t.objectStore('values'),t.objectStore('backups'),v=>{result=v},e=>{error=e;t.abort()});}catch(e){error=e;t.abort();}});}
function read(key){return tx('readonly',(s,b,done)=>{const r=s.get(key);r.onsuccess=()=>done(r.result??null);});}
async function migrate(key){const legacy=root.localStorage.getItem(key);let value=await read(key);if(legacy!==null){
 await tx('readwrite',(s,b,done,fail)=>{const r=s.get(key);r.onsuccess=()=>{const existing=r.result??null;const backup=b.get('legacy:'+key);backup.onsuccess=()=>{if(!backup.result)b.put({key,value:legacy,at:new Date().toISOString()},'legacy:'+key);};if(existing!==null&&existing!==legacy){b.put({key,value:legacy,at:new Date().toISOString()},'conflict:'+key+':'+crypto.randomUUID());done(false);return;}if(existing===null)s.put(legacy,key);done(true);};});
 value=await read(key);if(value!==legacy)throw Error('新旧の保存データが競合しています。両方を保全したため自動上書きを停止しました：'+key);
 // Never discard a legacy value that changed while the transaction was in progress.
 const current=root.localStorage.getItem(key);if(current!==null&&current!==legacy)throw conflict();if(current===legacy)root.localStorage.removeItem(key);
 }
 cache.set(key,value);return value;
}
function notify(key){root.dispatchEvent(new CustomEvent('ry-durable-updated',{detail:{key}}));try{root.localStorage.setItem(SIGNAL,JSON.stringify({key,nonce:crypto.randomUUID()}));}catch{/* Persistence succeeded; notification is best effort. */}}
async function set(key,value,expected){await ready;if(problem)throw problem;if(!keys.has(key))throw Error('保存先が未登録です');if(root.localStorage.getItem(key)!==null)throw Error('旧画面で保存されたデータがあります。再読み込みして照合してください');value=String(value);
 await tx('readwrite',(s,b,done,fail)=>{const r=s.get(key);r.onsuccess=()=>{const old=r.result??null;if(expected!==undefined&&old!==expected){fail(conflict());return;}s.put(value,key);done(value);};});
 const actual=await read(key);if(actual!==value)throw Error('保存後の照合中に別画面の更新を検出しました。再読み込みしてください');cache.set(key,value);notify(key);return value;
}
async function refresh(key){await ready;if(problem)throw problem;const value=await migrate(key);return value;}
const ready=(async()=>{if(!root.RYCompactStorage)await import('./storage_compact.js?v=20261202-durable');if(!root.indexedDB)throw Error('大容量保存が利用できません。元の保存データは保持しています');db=await new Promise((resolve,reject)=>{const r=root.indexedDB.open('ry_listing132_history_v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('values');r.result.createObjectStore('backups');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('保存データを開けません。古い作業画面を閉じて再読み込みしてください'));});db.onversionchange=()=>{db.close();problem=Error('保存先が更新されました。再読み込みしてください');};for(const key of keys)await migrate(key);return true;})();
// Attach a rejection handler immediately, while preserving the rejected ready promise for callers.
ready.catch(e=>{problem=e;const show=()=>{const p=document.createElement('p');p.setAttribute('role','alert');p.style.cssText='padding:20px;background:#702a2a;color:white';p.textContent='保存データの読み込みを停止しました：'+e.message;document.body?.prepend(p);};if(root.document){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show();}});
root.RYDurableStorage={ready,getItem(key){if(problem)throw problem;if(!cache.has(key))throw Error('保存データの読み込み中です');return cache.get(key);},setItem:set,refresh,keys:[...keys],async persist(N,key,value,expected){let raw;const next=N.persist({setItem(k,v){raw=v},getItem(){return raw}},key,value);await set(key,raw,expected);return next;},async backup(){await ready;return tx('readonly',(s,b,done)=>{const out={values:{},backups:{}};let pending=2;for(const [store,name]of [[s,'values'],[b,'backups']]){const r=store.openCursor();r.onsuccess=()=>{const c=r.result;if(c){out[name][c.key]=c.value;c.continue();}else if(--pending===0)done(out);};}});},async capacity(){await ready;const s=await navigator.storage.estimate();return {usage:s.usage,quota:s.quota,available:s.quota-s.usage};}};
root.addEventListener('storage',async e=>{let key;if(e.key===SIGNAL){try{key=JSON.parse(e.newValue).key}catch{return;}}else if(keys.has(e.key)&&e.newValue!==null)key=e.key;else return;if(!keys.has(key))return;try{await refresh(key);root.dispatchEvent(new CustomEvent('ry-durable-external',{detail:{key}}));}catch(error){problem=error;root.dispatchEvent(new CustomEvent('ry-durable-external',{detail:{key,error:error.message}}));}});
})(globalThis);
