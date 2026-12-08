'use strict';
importScripts('panel-visibility.js');
importScripts('sale-ai-core.js','sale-ai-config.js');
const RESULT='ry132_sale_ai_result:',PENDING='ry132_sale_ai_pending:',WORK='ry132_mercari_action_v2:';let serial=Promise.resolve();
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(v=>v.toString(16).padStart(2,'0')).join('');}
async function handle(m,sender){
 if(m.type==='RY132_SALE_GENERATE'||m.type==='RY132_SALE_FEEDBACK'){
  const id=RY132SaleAI.listingId(sender.url);if(!id||!sender.tab)throw Error('商品ページから押してください');
  const job=(await chrome.storage.local.get(WORK+id))[WORK+id];let c=job?.saleContext;RY132SaleAI.validate(c);if(c.listingId!==id||c.code!==job.code||RY132SaleAI.key(c)!==m.contextKey)throw Error('作業指示が変わりました');
  if(c.role!=='OWNER'||!RY132SaleAIConfig.enabled)return {ok:false,fallback:true,reason:'通常文を使用します（API未接続）'};
  const baseKey=await digest(RY132SaleAI.key(c));
  if(m.type==='RY132_SALE_FEEDBACK'){
   if(!['copied_api','copied_normal','selected_ai','selected_normal','requested_rewrite'].includes(m.event)||typeof m.text!=='string'||m.text.length>1000)return {ok:false};
   const at=new Date().toISOString();await chrome.storage.local.set({['ry132_sale_ai_feedback:'+crypto.randomUUID()]:{event:m.event,at,code:c.code,listingId:c.listingId,contextKey:baseKey,text:m.text,styleVersion:String(m.styleVersion||'').slice(0,80)}});
   return {ok:true};
  }
  const cached=(await chrome.storage.local.get(RESULT+baseKey))[RESULT+baseKey];
  const all=await chrome.storage.session.get(null),prior=Object.entries(all).filter(([name])=>name.startsWith(PENDING)).map(([,v])=>v).find(v=>(v.baseKey||v.key)===baseKey&&Date.now()-v.at<300000);
  if(prior)return {ok:true,pending:true,key:prior.key};
  if(!m.regenerate&&cached?.ok){try{return {ok:true,result:{...cached,text:RY132SaleAI.compose(c,cached.highlight)},key:baseKey};}catch{return {ok:false,fallback:true};}}
  if(m.regenerate)c={...c,generationNonce:crypto.randomUUID(),previousCopy:cached?.highlight?.copy||''};
  const k=await digest(RY132SaleAI.key(c));
  const endpoint=RY132SaleAIConfig.endpoint;if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint))return {ok:false,fallback:true,reason:'通常文を使用します（接続先未確認）'};
  const nonce=crypto.randomUUID(),tab=await chrome.tabs.create({url:'about:blank',active:false});await chrome.storage.session.set({[PENDING+k]:{key:k,baseKey,tabId:tab.id,originTabId:sender.tab.id,nonce,context:c,at:Date.now()}});await chrome.tabs.update(tab.id,{url:endpoint+'?ry132_sale=1&nonce='+encodeURIComponent(nonce)});return {ok:true,pending:true,key:k};
 }
 if(m.type==='RY132_SALE_RELAY_GET'||m.type==='RY132_SALE_RELAY_RESULT'){
  if(!sender.tab||!/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com\//.test(sender.url||''))throw Error('UNTRUSTED_RELAY');
  const all=await chrome.storage.session.get(null),job=Object.entries(all).filter(([k])=>k.startsWith(PENDING)).map(([,v])=>v).find(v=>v.tabId===sender.tab.id&&v.nonce===m.nonce&&Date.now()-v.at<300000);if(!job)throw Error('NO_PENDING_REQUEST');
  if(m.type==='RY132_SALE_RELAY_GET')return {ok:true,context:job.context,requestId:job.key};
  const r=m.result;let safe={ok:false,source:'fallback',reason:'通常文を使用します（APIを利用できません）'};
  try{if(r?.ok&&r.source==='api'&&r.requestId===job.key){const text=RY132SaleAI.compose(job.context,r.highlight);safe={ok:true,source:'api',text,highlight:r.highlight,requestId:job.key,model:String(r.model||''),usage:r.usage||null,generatedAt:String(r.generatedAt||'')};}}catch{/* Invalid output falls back without a second request. */}
  const results={[RESULT+job.key]:safe};if(safe.ok)results[RESULT+(job.baseKey||job.key)]=safe;await chrome.storage.local.set(results);await chrome.storage.session.remove(PENDING+job.key);await chrome.tabs.remove(sender.tab.id);return {ok:true};
 }
 throw Error('UNKNOWN_MESSAGE');
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(!m?.type?.startsWith('RY132_SALE_'))return false;serial=serial.catch(()=>{}).then(()=>handle(m,sender)).then(reply).catch(()=>reply({ok:false,fallback:true,reason:'通常文を使用します（確認または通信ができません）'}));return true;});
