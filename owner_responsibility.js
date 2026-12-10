/* Shared owner responsibility: public registry contains product digests only. */
(function(root){'use strict';
const FORMAT='ry-owner-responsibility-v1',PREFIX='ry132-owner-pinpoint-v1\0',TTL=60000;
const cache=new Map();let current=null,checkedAt=0,inflight=null,error='';
function validate(x){if(x?.format!==FORMAT||typeof x.revision!=='string'||!Array.isArray(x.products)||x.products.length>10000||x.products.some(k=>!/^[a-f0-9]{64}$/.test(k))||new Set(x.products).size!==x.products.length)throw Error('担当情報の形式を確認できません');return x;}
async function key(id){if(!id)return '';if(!cache.has(id)){const bytes=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(PREFIX+id));cache.set(id,Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join(''));}return cache.get(id);}
function id(j){return j?.productId||j?.shopProductId||'';}
async function prepare(items){await Promise.all([...new Set(items.map(id).filter(Boolean))].map(key));}
function ready(){return !!current&&!error&&Date.now()-checkedAt<2*TTL;}
function owned(j){return !!current&&current.products.includes(cache.get(id(j)));}
function context(items){return {coordinationRequired:true,coordinationReady:ready(),ownerProductIds:ready()?[...new Set(items.filter(owned).map(id))]:[]};}
async function refresh(force=false){
 if(inflight)return inflight;if(!force&&ready()&&Date.now()-checkedAt<TTL)return current;
 inflight=(async()=>{try{const r=await fetch('owner_responsibility.json?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('担当情報を取得できません');const next=validate(await r.json());current=next;checkedAt=Date.now();error='';return current;}catch(e){error='担当情報を取得できません。接続を確認して再確認してください。';throw Error(error);}finally{inflight=null;}})();return inflight;
}
async function assertStaff(items){await prepare(items);await refresh(true);if(items.some(owned))throw Error('この商品はオーナーが最後まで担当します。スタッフの価格・コメント・出品操作は不要です。');}
async function assertOwner(c){await prepare([c]);await refresh(true);if(!owned(c))throw Error('スタッフ側の作業停止を準備中です。候補は保存されています。');}
const api={FORMAT,PREFIX,validate,key,prepare,ready,owned,context,refresh,assertStaff,assertOwner};
if(typeof module!=='undefined')module.exports=api;else root.OwnerResponsibility=api;
})(globalThis);
