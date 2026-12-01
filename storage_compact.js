(function(root){'use strict';
const prefix='RYLZ1:',keys=new Set(['ry_owner_results_v1','ry_owner_conflicts_v1','ry_normal_sales_v1_staff_A','ry_normal_sales_v1_staff_B','ry_normal_sales_v1_staff_OWNER']);
function lzwPack(text){const bytes=new TextEncoder().encode(text);if(!bytes.length)return prefix;const dict=new Map();let next=256,w=String.fromCharCode(bytes[0]),out=[];for(let i=1;i<bytes.length;i++){const c=String.fromCharCode(bytes[i]),wc=w+c;if(dict.has(wc)){w=wc;continue;}out.push(w.length===1?w.charCodeAt(0):dict.get(w));if(next<65536)dict.set(wc,next++);w=c;}out.push(w.length===1?w.charCodeAt(0):dict.get(w));let raw='';for(const n of out)raw+=String.fromCharCode(n>>8,n&255);return prefix+btoa(raw);}
function lzwUnpack(value){if(value===null||!value.startsWith(prefix))return value;const raw=atob(value.slice(prefix.length));if(!raw.length)return '';if(raw.length%2)throw Error('保存データの形式を確認できません');const dict=Array.from({length:256},(_,i)=>String.fromCharCode(i));let next=256,w=String.fromCharCode((raw.charCodeAt(0)<<8)|raw.charCodeAt(1)),parts=[w],length=w.length;for(let i=2;i<raw.length;i+=2){const code=(raw.charCodeAt(i)<<8)|raw.charCodeAt(i+1),entry=dict[code]??(code===next?w+w[0]:null);if(entry===null)throw Error('保存データを復元できません');parts.push(entry);length+=entry.length;if(length>100000000)throw Error('保存データが大きすぎます');if(next<65536)dict[next++]=w+entry[0];w=entry;}const bytes=new Uint8Array(length);let i=0;for(const part of parts)for(let j=0;j<part.length;j++)bytes[i++]=part.charCodeAt(j);return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
// Repeated carry histories and CSV catalogs are stored once, without dropping any events.
const dagPrefix='RYD1:';
function legacyPack(text){
 let compact=lzwPack(text);
 try{const value=JSON.parse(text);if(JSON.stringify(value)!==text)return compact;
 const nodes=[],seen=new Map();function visit(v){let node;if(v===null||typeof v!=='object')node=['v',v];else if(Array.isArray(v))node=['a',v.map(visit)];else node=['o',Object.entries(v).map(([k,x])=>[k,visit(x)])];const key=JSON.stringify(node);if(seen.has(key))return seen.get(key);const id=nodes.length;nodes.push(node);seen.set(key,id);return id;}
 const rootId=visit(value),encoded=dagPrefix+lzwPack(JSON.stringify([nodes,rootId]));if(encoded.length<compact.length)compact=encoded;
 }catch(e){/* Non-JSON values retain the original lossless encoding. */}return compact;
}
function legacyUnpack(value){if(value===null||!value.startsWith(dagPrefix))return lzwUnpack(value);const [nodes,rootId]=JSON.parse(lzwUnpack(value.slice(dagPrefix.length)));if(!Array.isArray(nodes)||!Number.isInteger(rootId)||rootId<0||rootId>=nodes.length)throw Error('保存データの参照が不正です');const built=[];const ref=(id,limit)=>{if(!Number.isInteger(id)||id<0||id>=limit)throw Error('保存データの参照が不正です');return built[id];};nodes.forEach((n,i)=>{if(n[0]==='v')built.push(n[1]);else if(n[0]==='a')built.push(n[1].map(id=>ref(id,i)));else if(n[0]==='o')built.push(Object.fromEntries(n[1].map(([k,id])=>[k,ref(id,i)])));else throw Error('保存データの種類が不正です');});return JSON.stringify(built[rootId]);}
const densePrefix='RYU1:';
function pack(text){const value=legacyPack(text);let out=densePrefix;for(let i=0;i<value.length;i+=2)out+=String.fromCharCode(0x1000+(value.charCodeAt(i)<<7)+(i+1<value.length?value.charCodeAt(i+1):0));return out;}
function unpack(value){if(value?.startsWith(densePrefix)){let out='';for(let i=densePrefix.length;i<value.length;i++){const n=value.charCodeAt(i)-0x1000;if(n<0||n>=16384)throw Error('保存データの文字形式が不正です');out+=String.fromCharCode(n>>7);if(n&127)out+=String.fromCharCode(n&127);}value=out;}return legacyUnpack(value);}
const api={pack,unpack};if(typeof module!=='undefined')module.exports=api;
if(!root.Storage||root.RYCompactStorage)return;root.RYCompactStorage=api;const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
// Cache decoded values only while the native stored string is unchanged (including other tabs).
const decoded=new Map();
function remember(key,raw,text){decoded.delete(key);decoded.set(key,{raw,text});while(decoded.size>2)decoded.delete(decoded.keys().next().value);return text;}
Storage.prototype.getItem=function(key){key=String(key);const value=get.call(this,key);if(this!==root.localStorage||!keys.has(key))return value;const hit=decoded.get(key);return hit&&hit.raw===value?hit.text:remember(key,value,unpack(value));};
Storage.prototype.setItem=function(key,value){key=String(key);value=String(value);if(this!==root.localStorage||!keys.has(key))return set.call(this,key,value);const current=get.call(this,key),hit=decoded.get(key);if(hit&&hit.raw===current&&hit.text===value)return;const compressed=pack(value),stored=compressed.length<value.length?compressed:value;if(unpack(stored)!==value)throw Error('保存前の照合に失敗しました。既存データは変更していません');try{set.call(this,key,stored);}catch(e){if(e.name==='QuotaExceededError')throw Error('保存容量が不足しています。データは削除せず、オーナー用JSONを保存してください。今回の変更は保存されていません');throw e;}const readback=get.call(this,key);if(unpack(readback)!==value)throw Error('保存後の照合に失敗しました');remember(key,readback,value);};
// Explicit, bounded capacity check. The temporary key is always removed; saved records are untouched.
api.measureCapacity=function(){const storage=root.localStorage,remove=Storage.prototype.removeItem;let usedBytes=0;for(let i=0;i<storage.length;i++){const key=storage.key(i),value=get.call(storage,key);usedBytes+=2*(key.length+(value||'').length);}
 const key='ry_capacity_probe_'+Date.now()+'_'+Math.random().toString(36).slice(2);let low=0,high=5*1024*1024,atLeast=false;const fits=n=>{try{set.call(storage,key,'x'.repeat(n));return true;}catch(e){if(e.name==='QuotaExceededError')return false;throw e;}};
 try{if(fits(high)){low=high;atLeast=true;}else{while(high-low>8192){const mid=Math.floor((low+high)/2);if(fits(mid))low=mid;else high=mid;}}}finally{remove.call(storage,key);}
 return {usedBytes,availableBytes:low*2,precisionBytes:16384,atLeast};};
for(const key of keys){const value=get.call(localStorage,key);if(value&&!value.startsWith(densePrefix)){try{localStorage.setItem(key,unpack(value));}catch(e){console.warn('既存データを保持：'+e.message);}}}
})(globalThis);
