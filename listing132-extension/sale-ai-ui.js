(()=>{'use strict';let dispose=()=>{};
globalThis.RY132SaleAIUI={mount(parent,job,isSelling){
 dispose();const c=job?.saleContext;
 if(job?.platform!=='mercari'||c?.role!=='OWNER')return;
 const action=job.actions?.find(a=>/コメントをコピー$/.test(a.label)&&!a.label.includes('報告')),fallback=action?.text;
 if(!fallback)return;
 const make=tag=>document.createElement(tag),wrap=make('div'),label=make('label'),mode=make('select'),button=make('button'),status=make('p'),details=make('details'),summary=make('summary'),preview=make('textarea'),slow=make('button');
 wrap.style.cssText='border-top:1px solid #ccd8dd;margin-top:10px;padding-top:8px';label.textContent='セール文面';mode.setAttribute('aria-label','セール文面');
 for(const [v,t]of [['ai','APIセールコメント'],['normal','従来文']]){const o=make('option');o.value=v;o.textContent=t;mode.append(o);}mode.value='ai';label.append(mode);
 button.type=slow.type='button';button.textContent='セールコメントを生成・コピー';slow.textContent='従来文をコピー';slow.hidden=true;
 summary.textContent='コメントを見る';preview.readOnly=true;preview.setAttribute('aria-label','生成したセールコメント');preview.style.cssText='width:100%;box-sizing:border-box;min-height:180px;font:inherit;margin-top:6px';details.append(summary,preview);details.hidden=true;status.setAttribute('role','status');status.style.cssText='font-size:12px;margin:5px 0';wrap.append(label,button,slow,status,details);parent.append(wrap);
 let pendingKey='',slowTimer=null,timeout=null,generated='',ticket=0,live=true,fallbackCopied=false;
 function valid(){try{return isSelling()&&(RY132SaleAI.validate(c),true);}catch{return false;}}
 function clear(){clearTimeout(slowTimer);clearTimeout(timeout);}
 function reset(){clear();pendingKey='';button.disabled=false;generated='';fallbackCopied=false;slow.hidden=true;details.open=false;details.hidden=true;status.textContent='';button.textContent=mode.value==='normal'?'従来文をコピー':'セールコメントを生成・コピー';}
 async function clipboard(text,api){try{await navigator.clipboard.writeText(text);try{await chrome.storage.local.set({['ry132_copy_receipt:'+job.id]:{signature:JSON.stringify([job.code,job.id,job.day,job.actions]),index:job.actions.indexOf(action),at:Date.now()}});}catch{}if(live)status.textContent=(api?'API文':'従来文')+'をコピーしました。';}catch{details.hidden=false;details.open=true;preview.value=text;preview.focus();preview.select();status.textContent='開いた文を Ctrl+C でコピーしてください。';}}
 async function show(text,api,autoCopy){if(!live||!wrap.isConnected)return;preview.value=text;details.hidden=false;generated=api?text:'';button.disabled=false;button.textContent=api?'API文をコピー':mode.value==='normal'?'従来文をコピー':'従来文をコピー（API未利用）';slow.hidden=true;status.textContent=api?'API文ができました。':'従来文で進められます。';if(autoCopy)await clipboard(text,api);}
 function receive(r){clear();pendingKey='';if(!live)return;if(!valid()){button.disabled=false;status.textContent='商品状態・期限を作業ツールで確認してください。';return;}if(r?.ok&&r.source==='api')show(r.text,true,!fallbackCopied);else show(fallback,false,!fallbackCopied);}
 const changed=(changes,area)=>{if(live&&wrap.isConnected&&area==='local'&&pendingKey&&changes['ry132_sale_ai_result:'+pendingKey])receive(changes['ry132_sale_ai_result:'+pendingKey].newValue);};
 chrome.storage.onChanged.addListener(changed);dispose=()=>{live=false;ticket++;clear();chrome.storage.onChanged.removeListener(changed);};
 mode.onchange=()=>{ticket++;reset();};
 slow.onclick=()=>{if(valid()){fallbackCopied=true;preview.value=fallback;details.hidden=false;clipboard(fallback,false);}};
 button.onclick=async()=>{
  if(!valid()){status.textContent='販売中の商品と作業指示を確認してください。';return;}
  if(generated&&mode.value==='ai'){await clipboard(generated,true);return;}
  if(mode.value==='normal'||button.textContent==='従来文をコピー（API未利用）'){await show(fallback,false,true);return;}
  const mine=++ticket;button.disabled=true;status.textContent='生成中…';fallbackCopied=false;
  slowTimer=setTimeout(()=>{if(live&&mine===ticket){slow.hidden=false;status.textContent='生成待ちです。従来文でも進められます。';}},5000);
  timeout=setTimeout(()=>{if(live&&mine===ticket)receive(null);},25000);
  try{const r=await chrome.runtime.sendMessage({type:'RY132_SALE_GENERATE',contextKey:RY132SaleAI.key(c)});if(!live||mine!==ticket)return;if(r?.result){receive(r.result);return;}if(!r?.pending){receive(null);return;}pendingKey=r.key;const cached=(await chrome.storage.local.get('ry132_sale_ai_result:'+pendingKey))['ry132_sale_ai_result:'+pendingKey];if(live&&mine===ticket&&cached)receive(cached);}catch{if(live&&mine===ticket)receive(null);}
 };
}};
})();
