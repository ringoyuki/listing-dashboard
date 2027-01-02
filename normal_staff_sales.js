(function(root){'use strict';
const C=typeof module!=='undefined'?require('./single_work_core.js'):root.SingleWork;
const B=typeof module!=='undefined'?require('./shops_normal_price.js'):root.ShopsNormalPrice;
if(!B)throw Error('通常価格の保護データを読み込めません。再読み込みしてください');
const R=typeof module!=='undefined'?require('./single_transfer.js'):root.RYTransfer;
const I=typeof module!=='undefined'?require('./work_identity.js'):root.WorkIdentity;
const DAY=86400000,clone=x=>JSON.parse(JSON.stringify(x)),stamp=n=>new Date(n).toISOString(),date=C.date;
function ok(v,m){if(!v)throw Error(m);}
function keys(x,allowed){ok(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k)),'許可されない項目があります');}
const price=n=>Number.isSafeInteger(n)&&n>=300&&n<=9999999;
const hosts={mercari:'jp.mercari.com',rakuma:'item.fril.jp',yahoo_flea:'paypayfleamarket.yahoo.co.jp'};
function urlOK(url,platform){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname===hosts[platform];}catch{return false;}}
function instruction(x){keys(x,['format','type','receiptId','code','assignee','issuedAt','source','items','comments','carry','priorityIds']);ok(x.format==='ry-normal-v1'&&x.type==='instruction'&&/^\d{8}_\d{4,}$/.test(x.receiptId)&&['A','B','OWNER'].includes(x.assignee)&&Number.isFinite(Date.parse(x.issuedAt)),'受付情報が不正です');keys(x.source,['fileName','createdTime','modifiedTime','sha256']);ok(/^[a-f0-9]{64}$/.test(x.source.sha256)&&Number.isFinite(Date.parse(x.source.createdTime))&&Number.isFinite(Date.parse(x.source.modifiedTime)),'CSV基準情報がありません');keys(x.comments,['start','eve']);ok(typeof x.comments.start==='string'&&typeof x.comments.eve==='string'&&x.comments.start.length>0&&x.comments.eve.length>0,'既存コメントが必要です');ok(Array.isArray(x.items)&&x.items.length>0&&x.items.length<=1000,'仕事がありません');const ids=new Set(),lanes=new Set();for(const j of x.items){keys(j,['id','code','productId','title','platform','url','listedAt','round','previousKind','dueAt','normalPrice','historyRef','dateBasis']);ok(typeof j.id==='string'&&!ids.has(j.id)&&/^[A-E]\d+(?:_\d+)*$/.test(j.code)&&typeof j.productId==='string'&&j.productId&&typeof j.title==='string'&&Object.hasOwn(hosts,j.platform),'商品情報が不正です');ok(!lanes.has(j.productId+'|'+j.platform),'同一商品の同一販路が重複しています');ids.add(j.id);lanes.add(j.productId+'|'+j.platform);ok(!j.url||urlOK(j.url,j.platform),'販路URLが不正です');ok([0,1,2].includes(j.round)&&[null,'price','sale'].includes(j.previousKind)&&typeof j.historyRef==='string'&&j.historyRef.length>0,'履歴根拠が必要です');ok(Number.isFinite(Date.parse(j.listedAt))&&Number.isFinite(Date.parse(j.dueAt)),'販路の出品日時・確認期限が必要です');if(j.round===0)ok(Date.parse(j.dueAt)>=Date.parse(j.listedAt)+(j.historyRef==='owner-manual-shops'?0:10*DAY)&&j.previousKind===null,'初回10日前には出せません');if(j.previousKind==='sale')ok(price(j.normalPrice),'復帰価格の根拠が必要です');}
if(x.priorityIds)ok(Array.isArray(x.priorityIds)&&x.priorityIds.every(id=>ids.has(id)),'優先商品の指定が不正です');if(x.carry){keys(x.carry,['file','events','countedIds']);const p=x.carry.file;ok(p&&p.receiptId!==x.receiptId&&p.assignee===x.assignee&&Date.parse(p.issuedAt)<=Date.parse(x.issuedAt),'引継ぎ元受付が不正です');const state=replay(p,x.carry.events);ok(!x.carry.events.length||Date.parse(x.carry.events.at(-1).at)<=Date.parse(x.issuedAt),'引継ぎ時刻が不正です');ok(p.items.every(j=>x.items.some(k=>JSON.stringify(k)===JSON.stringify(j))),'引継ぎ商品・元指示を変更できません');ok(Array.isArray(x.carry.countedIds)&&new Set(x.carry.countedIds).size===x.carry.countedIds.length&&x.carry.countedIds.every(id=>state.firstProcessed.includes(id)),'計上済み履歴が不正です');}ok(x.code===x.items[0].code,'ファイルの代表管理番号が不一致です');return clone(x);}
function legacyFilename(x){return R.filename(x).replace(/\.json$/,'_'+(x.assignee==='OWNER'?'オーナー':x.assignee+'さん')+'.json');}
function filename(x){if(x.type!=='result')return legacyFilename(x);const t=new Date(Date.parse(x.exportedAt)+9*3600000).toISOString(),who=x.assignee==='OWNER'?'O':x.assignee;return who+t.slice(5,10).replace('-','')+'_'+t.slice(11,19).replaceAll(':','')+'_結果_'+t.slice(0,4)+'_'+x.receiptId+'.json';}
function filenameMatches(x,name){return name===filename(x)||name===legacyFilename(x);}
function initial(file){const f=instruction(file);const previous=file.carry?replay(file.carry.file,file.carry.events):null;const base={items:f.items.map(j=>({...j,stage:'wait',dueAt:j.dueAt,round:j.round,previousKind:j.previousKind,normalPrice:j.normalPrice,saleCount:0,priceCount:0,countsKnown:j.round===0,legacySaleCount:j.round,announced:false})),csv:null,identityReports:previous?.identityReports||{},observations:previous?.observations||{},statusRecords:previous?.statusRecords||[],firstProcessed:previous?.firstProcessed||[]};if(previous){const old=new Map(previous.items.map(j=>[j.id,j]));base.items=base.items.map(j=>old.get(j.id)||j);if(previous.staffBatch)base.staffBatch=previous.staffBatch;if(previous.staffImports)base.staffImports=clone(previous.staffImports);base.items.push(...previous.items.filter(j=>['owner-pinpoint','staff-pinpoint'].includes(j.historyRef)&&!base.items.some(k=>k.id===j.id)));}for(const j of base.items)if(f.priorityIds?.includes(j.id)&&!j.saleFinished&&j.previousKind!=='sale'&&!['sold','owner','hold','unlisted','reincarnating'].includes(j.stage))j.ownerPriority=true;return base;}
function fresh(s,at){ok(s.csv&&date(Date.parse(s.csv.at))===date(at)&&s.csv.latestConfirmed===true,'開始前に最新Shops CSVを読み、Driveで最新を選んだことを確認してください');}

// Confirmed by owner + current Shops CSV. Never infer identity from similar names or a reused ID.
// Use the installed reader to resolve its own historical corrections locally.
// Neither the old product records nor assignment-specific checksums belong in this module.
const previousReader=typeof module!=='undefined'?require('./normal_sales.js'):root.NormalSales;
if(!previousReader?.identityCorrection)throw Error('旧履歴を確認できません。ページを再読み込みしてください');
const identityCorrection=previousReader.identityCorrection;
function correctIdentity(s,e,file){
 const item=s.items.find(j=>j.id===e.itemId);
 ok(item&&e.confirmed===true&&identityCorrection(s,item.productId)?.itemId===item.id,'確認済みの商品対応と最新CSVが一致しません');
 const items=s.items.filter(j=>j.productId===item.productId&&!j.identityRetired).map(j=>{
  const base=file.items.find(o=>o.id===j.id);
  ok(base,'旧受付の商品情報を確認してください');
  return {...base,code:j.code,title:j.title,url:j.url||''};
 });
 const origin={...file,items,code:items[0].code};
 delete origin.carry;delete origin.priorityIds;
 const resolved=previousReader.replay(origin,[{...s.csv,catalog:s.csv.catalog.filter(c=>c.shopItemId===item.productId),id:file.receiptId+':1'},{...e,id:file.receiptId+':2'}]);
 const corrected=resolved.items.find(j=>j.id===item.id);
 ok(corrected?.identityCorrection,'訂正結果を照合できません');
 const f={productId:item.productId,key:corrected.identityCorrection.key,fromTitle:item.title,fromCode:item.code,
   toTitle:corrected.title,toCode:corrected.code};
 const amended=resolved.items.find(j=>j.platform==='rakuma'&&j.identityCorrection&&Object.hasOwn(j.identityCorrection,'fromUrl'));
 if(amended)f.rakumaUrl=amended.url;
 const fix=j=>{
  if(j?.productId!==f.productId||j.identityRetired)return;
  if((j.code===f.fromCode&&j.title===f.fromTitle)||(f.rakumaUrl&&j.code===f.toCode&&j.title===f.toTitle)){
   const fromCode=j.code,fromTitle=j.title,fromUrl=j.url;
   j.code=f.toCode;j.title=f.toTitle;
   if(f.rakumaUrl&&j.platform==='rakuma')j.url=f.rakumaUrl;
   j.identityCorrection={key:f.key,fromCode,fromTitle,at:e.at,eventId:e.id,...(f.rakumaUrl?{fromUrl}: {})};
  }
  if(j.replyResume)fix(j.replyResume);
 };
 s.items.forEach(fix);
 for(const r of s.statusRecords||[]){r.before.forEach(fix);r.after.forEach(fix);}
 if(s.reportUndo)s.reportUndo.items.forEach(fix);
 if(f.rakumaUrl)for(const j of s.items.filter(j=>j.productId===f.productId))if(s.observations)delete s.observations[j.id];
 return s;
}

function product(s,j){const a=s.csv?.catalog.filter(c=>c.shopItemId===j.productId&&c.code===j.code)||[];ok(a.length===1,'CSVの商品ID・管理番号が不一致です。旧IDを推測で置換しません');return a[0];}
function live(s,j,at){fresh(s,at);const c=product(s,j);ok(Number.isFinite(c.stock)&&c.stock>0,'Shops在庫0・不明。全販路売却と決めず保留してください');return c;}
function applyPolicy17(s,e){if(e.flowVersion>=17){for(const k of s.items.filter(k=>k.platform==='yahoo_flea'&&k.countsKnown)){if(k.stage==='wait'&&k.round===0)k.dueAt=stamp(Math.min(Date.parse(k.dueAt),Date.parse(k.listedAt)+5*DAY));if(k.stage==='owner'&&k.priceCount===2&&k.saleCount===0&&k.reason==='通常値下げ2回実施済み。追加値下げせずオーナー判断。'){k.stage='wait';k.reason='';}}}}
// Isolate modified products; retain immutable catalog and history references.
function copyForEvent(state,e){
 if(['staff_batch','identity_resolve','identity_report','policy','csv','identity_correct','correct_status','undo_report','pinpoint_start','pinpoint_cancel'].includes(e.op))return clone(state);
 const target=state.items.find(j=>j.id===e.itemId);
 return {...state,items:state.items.map(j=>target&&j.productId===target.productId?clone(j):j),
 firstProcessed:[...(state.firstProcessed||[])],observations:{...(state.observations||{})},
 statusRecords:[...(state.statusRecords||[])]};
}
const YAHOO_PRIORITY_PRICE=15000,YAHOO_SKIP_PRICE=10000;
function yahooCapacityPrice(s,j,at){
 const c=live(s,j,at),normal=B.basis(j.productId,at),value=normal===null?c.price:normal;
 ok(price(value),'Shopsのセール前価格を最新CSVで確認してください');
 return value;
}
function yahooCapacityCandidates(s,incoming){
 const rows=[];
 for(const item of s.items){
  if(item.platform!=='yahoo_flea'||item.productId===incoming.productId||!['wait','price'].includes(item.stage)||item.replyPriority)continue;
  const capture=s.observations?.[item.id];
  if(!capture||capture.code!==item.code||capture.state!=='selling'||capture.likes!==0||!capture.listedAt)continue;
  if(item.url&&item.url.replace(/\/$/,'')!==capture.url)continue;
  rows.push({item,capture});
 }
 return rows.sort((a,b)=>Date.parse(a.capture.listedAt)-Date.parse(b.capture.listedAt)||a.item.code.localeCompare(b.item.code));
}
function stockChecks(rows){
 ok(Array.isArray(rows)&&rows.length===3,'3販路の確認結果を入力してください');
 const platforms=['mercari','rakuma','yahoo_flea'];
 for(const platform of platforms){
  const found=rows.filter(r=>r&&r.platform===platform);ok(found.length===1,'3販路を重複なく確認してください');
  const r=found[0];keys(r,['platform','state','url','note']);
  ok(['missing','selling','sold','unknown'].includes(r.state),'未確認の販路があります');
  ok(typeof r.url==='string'&&typeof r.note==='string'&&r.note.length<=300,'確認結果の形式を確認してください');
  if(['selling','sold'].includes(r.state))ok(urlOK(r.url,platform),'販売中・売却済みの商品URLを入力してください');
  if(r.url)ok(urlOK(r.url,platform),'確認した販路の商品URLを入力してください');
  if(r.state==='unknown')ok(r.note.trim(),'確認できなかった理由を入力してください');
 }
 return clone(rows);
}
function recordStockChecks(s,j,e){
 if(e.flowVersion<30||!e.flowVersion)return;
 const rows=stockChecks(e.stockChecks);
 for(const k of s.items.filter(k=>k.productId===j.productId)){k.stockChecks=clone(rows);k.stockCheckedAt=e.at;}
}

// Reuse already replayed legacy prices across days; never replay or fetch inside a price comparison.
// A manual quote belongs to this inspection only. It never changes the Mercari work item.
function manualMercariItem(s,j,at){
 if(!['yahoo_flea','rakuma'].includes(j.platform)||j.identityRetired||!s.csv||I.issue(s,j))return null;
 const group=s.items.filter(k=>k.productId===j.productId&&!k.identityRetired);
 if(group.some(k=>k.stage==='sold'||k.stage==='reincarnating'||replyBlocks(k,j)||isStockEmpty(k)))return null;
 const matches=group.filter(k=>k.platform==='mercari'&&k.code===j.code);
 if(matches.length!==1)return null;
 const m=matches[0];
 if(!['owner','wait'].includes(m.stage)||m.ownerNext||I.issue(s,m))return null;
 const c=s.csv.catalog.find(k=>k.shopItemId===j.productId&&k.code===j.code);
 if(!c||!(c.stock>0)||crossPriceBasis(s,j,at))return null;
 return m;
}
function crossPriceBasis(s,j,at,version=39,manual=null){
 const c=product(s,j),matches=s.items.filter(m=>m.platform==='mercari'&&m.productId===j.productId&&m.code===j.code&&!m.identityRetired);
 if(matches.length!==1)return null;
 const m=matches[0];if(I.issue(s,m)||['sold','hold','reincarnating'].includes(m.stage))return null;
 let normal=null,current=null,source='';
 if(manual){
  // A confirmed absence is a separate input, never a fabricated Mercari quote.
  keys(manual,manual.unlisted===true?['itemId','code','unlisted']:['itemId','code','current','normal','sale']);
  ok(version>=40&&manualMercariItem(s,j,at)===m&&manual.itemId===m.id&&manual.code===j.code,'比較元のメルカリ商品を確認し直してください');
  if(manual.unlisted===true){
   source='個人メルカリ未出品を確認（Shopsのみ）';
  }else{
   ok(price(manual.current)&&price(manual.normal)&&(manual.sale===true?manual.normal>manual.current:manual.sale===false&&manual.normal===manual.current),'メルカリの現在価格とセール前の価格を確認してください');
   normal=manual.normal;current=manual.current;source='メルカリの手入力価格';
  }
 }else if(m.stage==='unlisted')source='メルカリ未出品の記録';
 else if(m.stage==='active'&&price(m.normalPrice)&&price(m.salePrice)){normal=m.saleMode==='request'?m.salePrice:m.normalPrice;current=m.salePrice;source='メルカリの開催中セール記録';}
 // Old inspect events can end in owner review without changing the price.
 // Replaying a recorded v37/38 comparison must still use its original basis.
 else if(version>=39&&m.stage==='owner'&&m.ownerInspection&&m.ownerInspection.eventId===m.lastEventId){
  const v=m.ownerInspection;
  if(v.productId!==m.productId||v.code!==m.code||v.url!==m.url||!(Date.parse(v.at)<=at))return null;
  normal=current=v.price;source='メルカリの最終確認価格';
 }
 else if(m.marketReference&&Number.isFinite(Date.parse(m.marketReference.at))&&Date.parse(m.marketReference.at)<=at){normal=m.marketReference.normal;current=m.marketReference.current;source='メルカリの最新確認・変更記録';}
 else if(['price','sale'].includes(m.stage)&&Date.parse(m.planAt)<=at&&price(m.before)){normal=m.before;current=m.before;source='記録済みのメルカリ確認価格';}
 else if(m.stage==='wait'&&['price','list'].includes(m.lastCompleted?.kind)&&Date.parse(m.lastCompleted.correctedAt||m.lastCompleted.at)<=at&&price(m.lastCompleted.price)){normal=m.lastCompleted.price;current=m.lastCompleted.price;source='記録済みのメルカリ実施価格';}
 else if(m.saleFinished&&['wait','owner'].includes(m.stage)&&Date.parse(m.dueAt)-7*DAY<=at&&price(m.normalPrice)){normal=m.saleMode==='request'?m.salePrice:m.normalPrice;current=normal;source='記録済みのメルカリ終了処理価格';}
 else return null;
 if(m.stage!=='unlisted'&&manual?.unlisted!==true&&(!price(normal)||!price(current)))return null;
 const shopsNormal=B.basis(j.productId,at)??c.price;
 const shopsCurrent=Object.hasOwn(c,'displayPrice')?c.displayPrice:B.basis(j.productId,at)===null?c.price:null;
 if(!price(shopsNormal))return null;
 return {mercariNormal:normal,mercariCurrent:current,shopsNormal,shopsCurrent,
 normalTarget:normal===null?shopsNormal:Math.min(normal,shopsNormal),
 currentTarget:price(shopsCurrent)?current===null?shopsCurrent:Math.min(current,shopsCurrent):null,source};
}
// JST. Roll back each rule by setting its exclusive 'until' date. Replay uses
// the stored versions, so a rollback never cancels a wait or catches up on posts.
const normalRules={
 startOnly:{from:'2026-12-16',until:null},
 rakumaWait:{from:'2026-12-16',until:null}
};
function inWindow(rule,day){return day>=rule.from&&(!rule.until||day<rule.until);}
function regularSale(j){return ['mercari','rakuma'].includes(j.platform)&&!j.pinpointKey&&j.saleMode!=='request';}
function workEvent(e,j,now){
 if(!j)return e;
 if(e.op==='old_sale_next'&&j.platform==='rakuma'&&e.manualMercari&&e.confirmed===true&&e.commentsConfirmed===true)e={...e,identityConfirmed:true,conflict:false};
 if(j.platform==='rakuma'&&(e.op==='old_sale_next'||(e.op==='inspect'&&e.saleState==='selling'))&&inWindow(normalRules.rakumaWait,date(now)))return {...e,flowVersion:41};
 if(e.op==='old_sale_next'&&j.platform==='rakuma'&&e.manualMercari)return {...e,flowVersion:40};
 if(e.op==='execute'&&j.stage==='sale'&&regularSale(j)&&inWindow(normalRules.startOnly,date(now)))return {...e,flowVersion:42};
 return e;
}
function startOnly(j,now){
 if(j.stage!=='active'||!regularSale(j)||j.rescheduledSale)return false;
 if(j.startOnly)return true;
 // Include sales already open at cutover without modifying their announce log.
 const rule=normalRules.startOnly;
 if(date(now)<rule.from)return false;
 if(!rule.until)return true;
 const lastSale=j.lastCompleted?.kind==='sale'?Date.parse(j.lastCompleted.at):NaN;
 const adopted=Date.parse(j.adoptedAt);
 const began=Number.isFinite(lastSale)&&(!Number.isFinite(adopted)||lastSale>=adopted)?lastSale:
  Number.isFinite(adopted)?adopted:Date.parse(j.endAt);
 return Number.isFinite(began)&&date(began)<rule.until;
}
function quietWait(j,now){
 return j.task==='wait'&&!j.replyPriority&&!j.replyWaiting&&
  (j.staffDeferred||startOnly(j,now)||(j.stage==='active'&&!!j.pinpointKey)||(j.stage==='wait'&&!!j.rakumaSkip));
}
function skipRakumaDrop(s,j,e,c,at,basis,previous){
 // A low band (0–1 or 0–2) is not proof of zero. Never use an old capture.
 const o=s.observations?.[j.id];
 const freshTime=t=>{const ms=Date.parse(t);return ms<=at&&ms>=at-15*60000&&date(ms)===date(at);};
 const exact=Number.isSafeInteger(e.likes)&&e.likes>=0&&e.likes<saleThreshold(c)?e.likes:
  o&&(o.state==='selling'||(o.state==='old_sale'&&e.commentsConfirmed===true&&e.confirmed===true))&&o.code===j.code&&o.shopProductId===j.productId&&o.price===e.currentPrice&&
  o.likes<saleThreshold(c)&&freshTime(o.recordedAt)&&freshTime(o.capturedAt)&&
  urlOK(j.url,'rakuma')&&new URL(j.url).pathname.replace(/\/$/,'')===new URL(o.url).pathname?o.likes:null;
 const count=previous?.basis===basis?previous.count+1:1;
 const days=exact===null?7:(exact===0?[7,14,30]:[7,7,14])[Math.min(2,count-1)];
 j.rakumaSkip={count,basis,days,likes:exact};
 // Only unmarked v41 inspections could be followed by a real legacy price change.
 if(!e.rakumaWait)j.rakumaSkip.legacy={id:e.id,at:e.at,price:e.currentPrice,url:j.url,likes:saleLikes(e,c)};
 j.stage='wait';j.dueAt=stamp(at+days*DAY);j.priceAlignMaintain=e.at;
 j.reason='通常値下げをすると価格を戻す対象になるため、価格を維持しました。'+days+'日後に再確認します。';
}
function crossPriceDecision(s,j,currentPrice,at,version=39,manual=null){
 return decisionFromBasis(j,currentPrice,crossPriceBasis(s,j,at,version,manual));
}
function decisionFromBasis(j,currentPrice,refs){
 ok(refs,'同じ商品のメルカリを先に確認してください。セール中は元の価格と現在価格を引き継いでください');
 ok(price(currentPrice),'現在価格を確認してください');
 if(j.platform==='rakuma')return currentPrice*100<=refs.normalTarget*95?{kind:'rakuma-return',target:refs.normalTarget,refs}:null;
 ok(j.platform==='yahoo_flea'&&price(refs.currentTarget),'Shopsの販売価格が未確認です。本日のCSVを読み直してください');
 const round=Math.max(j.yahooPriceReviewCount||0,j.priceCount||0)+1;
 if(currentPrice>refs.currentTarget)return {kind:'yahoo-match',target:refs.currentTarget,round,refs};
 if(round===2){
  const target=Math.max(300,currentPrice%1000===0?currentPrice-100:Math.floor(currentPrice/1000)*1000);
  if(target<currentPrice)return {kind:'yahoo-trim',target,round,refs};
 }
 return {kind:'maintain',target:currentPrice,round,refs};
}
function alignmentDue(j,at){
 return j?.stage==='price'&&j.planVersion>=37&&j.priceAlignKind?date(Date.parse(j.planAt))===date(at)?'price':'inspect':null;
}
// Rebuilt from the immutable inspection and its CSV during replay. No schema
// change, additional history scan, or re-interpretation of past executions.
const planFacts=new WeakMap();
function planInput(file,events,j){
 if(!j?.planAt||!j.lastEventId)return null;
 for(let f=file,es=events;f;es=f.carry?.events,f=f.carry?.file){
  const index=Number(j.lastEventId.slice(j.lastEventId.lastIndexOf(':')+1))-1;
  const e=es?.[index];
  if(!e||e.id!==j.lastEventId)continue;
  if(e.itemId!==j.id||e.at!==j.planAt||!['inspect','old_sale_next'].includes(e.op))return null;
  if(j.stage!=='list'&&e.currentPrice!==j.before)return null;
  return e;
 }
 return null;
}
function checkRakumaPlan(s,j,at,file,events){
 if(!j||j.platform!=='rakuma'||!['price','sale'].includes(j.stage)||j.priceAlignKind||
    j.ownerNext||j.restartSale||j.planVersion<37||j.salePolicy!=='percent-accessory-v1')return null;
 const prior=planInput(file,events,j),basis=prior&&planFacts.get(prior);
 ok(basis&&basis.product===j.productId&&basis.code===j.code&&basis.url===j.url&&basis.target===j.target&&basis.stage===j.stage,
  '今回の入力が確認できません。入力に戻り、販売ページを確認してください。');
 ok(date(Date.parse(j.planAt))===date(at),'確認日が変わりました。再確認してください');
 const c=live(s,j,at);
 ok(!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&(k.stage==='sold'||replyBlocks(k,j)||k.stage==='reincarnating')),'商品情報・販売状態を確認し直してください');
 const manual=sharedMercari(s,j,at,events,file)?.value||null;
 const refs=crossPriceBasis(s,j,at,40,manual);
 ok(refs&&price(refs.normalTarget),'メルカリの比較価格を確認し直してください。');
 const thresholdChanged=basis.threshold!==saleThreshold(c);
 const changed=thresholdChanged||refs.normalTarget!==basis.normal||!sameQuote(manual,prior.manualMercari);
 return {changed,prior,manual,thresholdChanged,normal:refs.normalTarget,was:basis.normal};
}

// A quote is local to today's receipt. Prefer the existing market record whenever
// available. A later Mercari action or identity change invalidates the fallback.
function sharedMercari(s,j,at,events,file){
 const m=manualMercariItem(s,j,at);if(!m)return null;
 const group=s.items.filter(x=>!x.identityRetired&&x.productId===j.productId&&x.code===j.code);
 const day=date(at);
 for(let i=events.length-1;i>=0;i--){
  const e=events[i],time=Date.parse(e.at);if(time>at||date(time)!==day)return null;
  if(e.itemId===m.id||e.op.startsWith('identity_')&&group.some(x=>x.id===e.itemId))return null;
  if(!e.manualMercari||!group.some(x=>x.id===e.itemId))continue;
  const v=e.manualMercari;
  if(v.code!==j.code||v.itemId!==m.id)return null;
  return {value:clone(v),at:e.at};
 }
 return file?.carry?sharedMercari(s,j,at,file.carry.events,file.carry.file):null;
}
// Derive the latest valid basis only for a prospective action. Historical
// execute records are replayed with the quote originally used by that plan.
function listingPrice(j,c,version){
 const p=j.platform==='rakuma'?c.price:version>=15?Math.max(300,Math.min(Math.floor(c.price/1000)*1000,c.price-500)):version>=13?Math.max(300,c.price-500):Math.floor(c.price/1000)*1000;
 ok(price(c.price)&&price(p),'Shops価格から新規価格を決定できません');
 return p;
}
// A reply makes its own item a priority. It never releases a different
// market, a pending reply, a hold, or a sold/out-of-stock product.
function replyBlocks(k,j){
 return k.replyWaiting||(k.replyPriority&&!(k.id===j.id&&k.replyWaiting===false&&k.replyInstruction&&k.stage!=='hold'));
}
function currentPlan(s,j,at,file,events){
 if(j?.staffPick&&j.stage==='sale')checkStaffPick(s,j,at);
 if(j?.stage==='list'&&['rakuma','yahoo_flea'].includes(j.platform)){
  ok(date(Date.parse(j.planAt))===date(at),'確認日が変わりました。新規出品の前に再確認してください。');
  const c=live(s,j,at);
  ok(!j.identityRetired&&!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&
    (k.stage==='sold'||k.stage==='reincarnating'||replyBlocks(k,j)||isStockEmpty(k))),'商品情報・販売状態を確認し直してください');
  const normal=listingPrice(j,c,j.planVersion);
  const skip=j.platform==='yahoo_flea'&&yahooCapacityPrice(s,j,at)<=YAHOO_SKIP_PRICE;
  if(!skip&&normal===j.target)return null;
  const prior=planInput(file,events,j);
  ok(prior?.op==='inspect'&&prior.saleState==='missing'&&prior.duplicateChecked===true,'新規出品の入力を確認できません。入力に戻り再確認してください。');
  return {listing:true,changed:true,skip,normal,was:j.target,prior};
 }
 if(!j?.priceAlignKind)return checkRakumaPlan(s,j,at,file,events);
 if(j.stage!=='price')return null;
 ok(date(Date.parse(j.planAt))===date(at),'確認日が変わりました。再確認してください。');
 const c=live(s,j,at);
 ok(!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&(k.stage==='sold'||replyBlocks(k,j)||k.stage==='reincarnating')),'商品情報・販売状態を確認し直してください');
 const prior=planInput(file,events,j);
 ok(prior,'今回の入力が確認できません。商品ページで確認し直してください。');
 const manual=sharedMercari(s,j,at,events,file)?.value||null;
 const refs=crossPriceBasis(s,j,at,40,manual);
 const prop=j.platform==='rakuma'?'normalTarget':'currentTarget';
 const normal=refs?.[prop],was=j.priceAlignBasis?.[prop];
 ok(price(normal)&&price(was),'比較元の価格を確認し直してください。');
 const d=decisionFromBasis(j,j.before,refs),t=saleThreshold(c);
 const thresholdChanged=!!(j.platform==='rakuma'&&prior.likesBand&&!['0-'+(t-1),t+'+'].includes(prior.likesBand));
 const changed=thresholdChanged||d?.kind!==j.priceAlignKind||d?.target!==j.target||normal!==was||!sameQuote(manual,prior.manualMercari);
 return {changed,normal,was,manual,prior,thresholdChanged};
}
function sameQuote(a,b){
 return ['itemId','code','unlisted','sale','normal','current'].every(k=>a?.[k]===b?.[k]);
}
function revisePlan(p,j,at){
 if(!p?.changed||p.thresholdChanged)return null;
 const {id,at:originalAt,manualMercari,rakumaWait,...e}=p.prior;
 if(date(Date.parse(originalAt))!==date(at))return null;
 if(p.manual){e.manualMercari=p.manual;e.flowVersion=Math.max(40,e.flowVersion||0);}
 return workEvent(e,j,at);
}
function workTask(j,at){
 return j.stage==='active'?activeTask(j,at,23):j.stage;
}
function operationInfo(j,task){
 const active=j.stage==='active';
 return {code:j.code,productId:j.productId,itemId:j.id,platform:j.platform,url:j.url||'',
  planId:j.lastEventId||'',planAt:j.planAt||'',task,
  before:active?j.salePrice??null:j.before??null,
  target:active?(task==='restore'?j.normalPrice:j.salePrice)??null:j.target??null,
  endAt:active?j.endAt:task==='sale'?date(Date.parse(j.planAt)+3*DAY)+'T00:00:00+09:00':''};
}
function startWork(s,j,at,file,events){
 if(j.staffPick&&j.stage==='sale')checkStaffPick(s,j,at);
 const task=workTask(j,at);
 if(!['price','sale','list','announce','restore'].includes(task))return null;
 const info=operationInfo(j,task);
 if(j.stage!=='active')ok(date(Date.parse(j.planAt))===date(at),'日付が変わりました。現在価格を確認し直してください。');
 const c=live(s,j,at);
 const prior=planInput(file,events,j),basis=prior&&planFacts.get(prior);
 return {...info,startedAt:stamp(at),basis:j.priceAlignBasis||{shopsNormal:c.price,shopsCurrent:c.displayPrice??null,
  normalTarget:basis?.normal??null,manual:prior?.manualMercari||null}};
}
function checkWork(s,j,w,at){
 ok(w&&j&&w.planId&&Number.isFinite(Date.parse(w.startedAt))&&Date.parse(w.startedAt)<=at,'作業を特定できません。オーナーに確認してください。');
 const started=Date.parse(w.startedAt);
 // A pre-update copy may already have been posted. Validate the saved facts only;
 // never offer another copy or count an unconfirmed post.
 const priorNotice=w.task==='announce'&&j.stage==='active'&&j.pinpointKey&&!j.announced&&!j.rescheduledSale&&
   started<Date.parse(j.endAt)&&date(started)>=pinpointNoticeDate(j);
 const task=priorNotice?'announce':workTask(j,started);
 ok(['price','sale','list','restore','announce'].includes(task)&&
   (j.stage==='active'||date(Date.parse(j.planAt))===date(started)&&Date.parse(j.planAt)<=started),
   '作業日時が一致しません。再実施せず保留してください。');
 const expected=operationInfo(j,task);
 ok(Object.keys(expected).every(k=>expected[k]===w[k]),'元の作業と一致しません。再実施せず保留してください。');
 live(s,j,at);
 ok(!j.identityRetired&&!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&
  (k.stage==='sold'||k.stage==='reincarnating'||k.stage==='hold'||replyBlocks(k,j)||isStockEmpty(k))),
  '商品情報・販売状態・商談を確認してください。作業を繰り返さず保留してください。');
 return task;
}
function completedFact(s,j,e,at){
 const w=e.doneFrom;
 keys(w,['startedAt','planId','planAt','code','productId','itemId','platform','url','task','before','target','endAt']);
 const task=checkWork(s,j,w,at);
 const expected=['announce','restore'].includes(task)?task:'execute';
 ok(e.op===expected&&e.flowVersion>=38&&e.confirmed===true&&e.identityConfirmed===true&&e.conflict===false&&
  e.saleState==='selling'&&price(w.target)&&e.currentPrice===w.target&&
  (task==='announce'||e.price===w.target)&&(!['sale','restore','announce'].includes(task)||e.commentsConfirmed===true),
  '商品ページの販売状態・実施価格・コメントを再確認してください。');
 const url=e.url||j.url;
 ok(I.pageURL(url,j.platform)&&(task==='list'||!j.url||url===j.url),'実施した商品ページのURLを確認してください。');
 return w;
}
function validateNewExecution(s,e,at,file,events){
 if(e.doneFrom)return; // completedFact checks confirmed facts separately, including replay.
 const j=s.items.find(j=>j.id===e.itemId);
 ok(!j?.rakumaSkip,'価格維持の記録があります。画面を更新してください');
 const plan=currentPlan(s,j,at,file,events);
 if(!plan?.changed)return;
 ok(!plan.listing&&!j.priceAlignKind&&e.targetEventId===plan.prior.id&&e.identityConfirmed===true&&e.conflict===false&&
    e.saleState==='selling'&&e.currentPrice===j.target&&e.price===j.target&&e.confirmed===true&&
    (j.stage!=='sale'||e.commentsConfirmed===true),
    '比較条件が変わりました。未実施なら最新条件で再判定してください。');
}
function validateAlignment(s,j,at,version=40){
 ok(alignmentDue(j,at)==='price','確認日が変わりました。入力に戻って確認し直してください');live(s,j,at);
 ok(!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&(k.stage==='sold'||replyBlocks(k,j)||k.stage==='reincarnating')),'商品情報・販売状態を確認し直してください');
 const d=crossPriceDecision(s,j,j.before,at,version,j.priceAlignManual);
 ok(d&&d.kind===j.priceAlignKind&&d.target===j.target,'比較元の価格が変わりました。入力に戻って確認し直してください');
 return d;
}
function updateMarketReference(s,e){
 const legacy=!(e.flowVersion>=37);
 if(legacy&&!(e.op==='inspect'&&e.saleState==='selling'&&e.commentStatus==='none'&&e.identityConfirmed===true&&e.conflict===false&&price(e.currentPrice)))return;
 const j=s.items.find(j=>j.id===e.itemId);if(j?.platform!=='mercari')return;
 if(legacy){
  if(j.stage==='owner'&&j.lastEventId===e.id&&urlOK(j.url,'mercari')){
   j.ownerInspection={eventId:e.id,at:e.at,price:e.currentPrice,productId:j.productId,code:j.code,url:j.url};
  }
  return;
 }
 if(['sold','hold','unlisted','reincarnating'].includes(j.stage)){delete j.marketReference;return;}
 let normal=null,current=null;
 if(e.op==='inspect'&&e.saleState==='selling'&&e.commentStatus==='none'||e.op==='owner_choice'&&['sale','price'].includes(e.decision)){normal=e.currentPrice;current=e.currentPrice;}
 if(['execute','correct'].includes(e.op)){
  if(j.stage==='active'){normal=j.saleMode==='request'?j.salePrice:j.normalPrice;current=j.salePrice;}
  else if(['price','list'].includes(j.lastCompleted?.kind)){normal=e.price;current=e.price;}
 }
 if(e.op==='adopt'){normal=e.normalPrice;current=e.currentPrice;}
 if(e.op==='restore'){normal=j.saleMode==='request'?j.salePrice:j.normalPrice;current=normal;}
 if(price(normal)&&price(current))j.marketReference={normal,current,at:e.at,eventId:e.id};
}


// Finished pinpoint sales stay in the owner's optional list. Keep the original
// timestamps for history and the normal seven-day wait for other sales.
function pinpointChoice(j,now){
 if(!j?.pinpointKey||j.identityRetired||j.replyWaiting||j.replyPriority||isStockEmpty(j))return false;
 if(j.ownerNext)return ownerNextTask(j,now)==='owner';
 return j.stage==='owner'||(j.stage==='wait'&&j.saleFinished===true&&j.previousKind==='sale');
}
const soldChannels=Object.freeze({mercari:'メルカリ',shops:'メルカリShops',rakuma:'ラクマ',yahoo_flea:'Yahoo!フリマ',auction:'ヤフオク',other:'その他'});
function ownerChoiceAvailable(j){return !!j&&['mercari','rakuma'].includes(j.platform)&&(j.stage==='owner'||j.stage==='wait'&&pinpointChoice(j,0)||!!j.ownerNext&&['price','sale'].includes(j.stage))&&!isStockEmpty(j)&&!j.identityRetired;}
function pinpointLimit(j,method){
 if(!j?.pinpointKey)return false;
 if(method==='price')return j.priceCount>=2;
 // An imported sale with an unknown round still counts as one confirmed sale.
 return method==='sale'&&Math.max(j.legacySaleCount||0,(j.saleCount||0)+(j.unknownRound?1:0))>=2;
}
function ownerChoiceProposal(j,method,currentPrice){
 ok(['sale','price'].includes(method)&&price(currentPrice),'商品ページの現在価格を入力してください');
 const repeat=j.saleFinished||j.saleCount>=1||j.legacySaleCount>=1;
 const rate=method==='price'?5:repeat?(currentPrice<30000?15:10):(currentPrice<30000?10:5);
 const target=Math.floor(currentPrice*(100-rate)/10000)*100;
 ok(price(target)&&target<currentPrice,'この金額では通常ルールの値下げができません');
 return {rate,target,repeat:!!repeat};
}
function ownerNextTask(j,now){
 if(!j?.ownerNext)return null;
 if(j.ownerNext.method==='relist')return j.stage==='owner'?'relist_planned':null;
 if(!['price','sale'].includes(j.stage))return null;
 return date(Date.parse(j.planAt))===date(now)?j.stage:'owner';
}
function ownerNextAuthorized(j,file,at){
 return file.assignee==='OWNER'&&j?.ownerNext&&j.ownerNext.method===j.stage&&['price','sale'].includes(j.stage)&&date(Date.parse(j.planAt))===date(at);
}


function validateOwnerNext(s,j,at,file){
 ok(ownerNextAuthorized(j,file,at),'確認日が変わりました。販売方法を選び直してください');
 live(s,j,at);ok(!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&(k.stage==='sold'||replyBlocks(k,j)||k.stage==='reincarnating')),'商品情報・販売状態を確認してください');
 const p=ownerChoiceProposal(j,j.ownerNext.method,j.before);ok(p.target===j.target,'予定価格を選び直してください');return p;
}

// A staff campaign is an additive instruction. Its import never records a sale.
function staffConflict(s,p,j){
 return s.items.some(k=>k.id!==j?.id&&((k.productId!==p.productId&&(k.code===p.code||k.url===p.url))||
   k.productId===p.productId&&(k.platform==='mercari'||k.code!==p.code||k.replyWaiting||k.identityRetired||
   ['active','sale','price','list','sold','hold','reincarnating','relist_planned'].includes(k.stage))));
}
// A batch adds instructions only. Keep the historical v1/v2 reducer unchanged.
function addRecurringPicks(s,e,file){
 const b=e.batch,at=Date.parse(e.at);
 keys(b,['format','assignee','receiptId','baseLength','through','items','batchId','keepWaiting']);
 const queued=b.keepWaiting===true;
 ok(!Object.hasOwn(b,'keepWaiting')||queued,'待機設定が不正です');
 ok(e.flowVersion===45&&b.format==='ry-staff-pin-v3'&&['A','B','OWNER'].includes(file.assignee)&&
    b.assignee===file.assignee&&b.receiptId===file.receiptId,'担当・受付番号を確認してください');
 ok(typeof b.batchId==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(b.batchId),'追加番号が不正です');
 ok(!s.staffImports?.some(r=>r.batchId===b.batchId),'取込済みの追加番号です');
 ok(Number.isSafeInteger(b.baseLength)&&b.baseLength>=0&&Number(e.id.split(':').pop())>b.baseLength,
    '提出時点の履歴がありません。最新の結果JSONを確認してください');
 const expiry=Date.parse(b.through+'T00:00:00+09:00');
 ok(/^\d{4}-\d\d-\d\d$/.test(b.through)&&Number.isFinite(expiry)&&date(expiry)===b.through&&date(at)<=b.through,
    '新規の開始期限を過ぎているか、日付が不正です');
 ok(Array.isArray(b.items)&&b.items.length>0,'追加する商品がありません');
 for(const key of ['url','code','productId'])ok(new Set(b.items.map(p=>p?.[key])).size===b.items.length,'追加内で商品が重複しています');
 fresh(s,at);
 const prior=s.staffBatch,offset=prior?.total??(s.staffImports||[]).reduce((n,r)=>n+r.accepted,0);
 const blocked=[],skip=(p,reason)=>blocked.push({code:p.code,reason});
 let accepted=0;
 for(const p of b.items){
  validateStaffItem(p,queued);
  const j=s.items.find(k=>k.productId===p.productId&&k.platform==='mercari');
  if(staffConflict(s,p,j)||s.items.some(k=>k!==j&&k.productId===p.productId&&(k.replyPriority||k.ownerNext||I.issue(s,k)))){
   skip(p,'別の出品・他販路を確認');continue;
  }
  if(j){
   const closed=j.saleFinished&&j.previousKind==='sale'&&(at>=Date.parse(j.dueAt)||
     queued&&Number.isFinite(Date.parse(j.dueAt))&&date(Date.parse(j.dueAt))<=b.through);
   const repeat=j.staffPick&&j.staffStarted&&j.pinpointKey==='staff:'+j.id&&j.stage==='wait'&&closed;
   const idle=!j.staffPick&&(!j.pinpointKey||j.pinpointKey==='staff:'+j.id&&closed)&&
     (j.stage==='owner'&&closed||j.stage==='wait'&&(at>=Date.parse(j.dueAt)||queued&&closed)&&(!j.saleFinished||closed));
   if(!(repeat||idle)||j.ownerNext||j.replyWaiting||j.replyPriority||j.identityRetired||j.unknownRound||
      j.deletedListing||j.listingSkipped||I.issue(s,j)||j.code!==p.code||j.url!==p.url||
      (j.lastEventId||'')!==p.expected||j.normalPrice!==p.price){
    skip(p,'既存の作業・履歴・待機を優先');continue;
   }
  }else if(p.expected||s.items.some(k=>k.productId===p.productId||k.id===p.productId+':mercari')){
   skip(p,'登録情報を確認');continue;
  }
  const matches=s.csv.catalog.filter(c=>c.shopItemId===p.productId||c.code===p.code);
  if(matches.length!==1||matches[0].code!==p.code||matches[0].shopItemId!==p.productId||matches[0].stock!==1){
   skip(p,'本日のCSVで商品・在庫を確認');continue;
  }
  const item=j||newStaffItem(p);
  const eligibleAt=queued&&j&&Date.parse(j.dueAt)>at?j.dueAt:e.at;
  if(queued&&date(nextStaffTime({staffPick:{...p,eligibleAt}},at))>b.through){
   skip(p,'開始期限までに待機が明けません');continue;
  }
  if(!j)s.items.push(item);
  delete item.pinpointKey;
  Object.assign(item,{stage:'wait',dueAt:eligibleAt,reason:'',staffStarted:false,saleFinished:false,
   staffPick:{...p,index:offset+accepted,batchId:b.batchId,through:b.through,...(queued?{eligibleAt}:{})}});
  accepted++;
 }
 ok(accepted>0,'追加なし。重複、対応中、待機中、商品・在庫の変更などで全件対象外です。元の作業は変わりません');
 (s.staffImports||=[]).push({batchId:b.batchId,through:b.through,accepted,blocked});
 // The legacy deadline remains attached to legacy items. Never reopen an expired batch.
 if(file.assignee!=='OWNER')s.staffBatch={...(prior||{through:b.through,blocked:[]}),total:offset+accepted};
 return s;
}
// A three-day sale must leave the following day for restoration before Shops starts.
function nextStaffTime(j,now){
 const p=j.staffPick;
 if(!p?.eligibleAt||j.staffStarted)return now;
 let t=Math.max(now,Date.parse(p.eligibleAt));
 const d=p.shopsSale;
 if(d&&date(t+3*DAY)>=d[0]&&date(t)<=d[1])t=Date.parse(d[1]+'T00:00:00+09:00')+DAY;
 return t;
}
function validateStaffItem(p,queued=false){
  keys(p,['code','title','url','productId','price','target','hook','expected','listedAt',...(queued?['shopsSale']:[])]);
  if(queued&&Object.hasOwn(p,'shopsSale')){
   const d=p.shopsSale;
   ok(Array.isArray(d)&&d.length===2&&d.every(x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&
    Number.isFinite(Date.parse(x+'T00:00:00+09:00'))&&date(Date.parse(x+'T00:00:00+09:00'))===x)&&d[0]<=d[1],
    'Shopsの期間を確認してください');
  }
  ok(/^[A-E]\d+(?:_\d+)*$/.test(p.code)&&/^[a-zA-Z0-9]+$/.test(p.productId)&&
    /^https:\/\/jp\.mercari\.com\/item\/m\d+$/.test(p.url)&&Number.isFinite(Date.parse(p.listedAt))&&
    typeof p.title==='string'&&p.title&&typeof p.hook==='string'&&p.hook.length<=150&&typeof p.expected==='string'&&
    price(p.price)&&price(p.target)&&p.target<p.price&&p.target*100>=p.price*80,'対象情報または価格が不正です');
}
function newStaffItem(p){
   return {id:p.productId+':mercari',code:p.code,productId:p.productId,title:p.title,url:p.url,listedAt:p.listedAt,
    platform:'mercari',historyRef:'staff-pinpoint',round:0,priceCount:0,saleCount:0,legacySaleCount:0,countsKnown:true,
    previousKind:null,normalPrice:p.price};
}
function pickThrough(s,j){return j.staffPick?.through||s.staffBatch?.through;}
function installStaffBatch(s,e,file){
 const b=e.batch;
 if(e.flowVersion===45)return addRecurringPicks(s,e,file);
 ok(!s.staffImports?.length,'継続追加後に旧版の配布は取り込めません');
 keys(b,['format','assignee','receiptId','baseLength','through','items']);
 const second=b.format==='ry-staff-pin-v2';
 ok(second ? s.staffBatch?.total===30&&!s.staffBatch.second : !s.staffBatch&&b.format==='ry-staff-pin-v1',
    '第1弾、第2弾の順に各1回だけ読み込んでください');
 ok(e.flowVersion===44&&['A','B'].includes(file.assignee)&&
    b.assignee===file.assignee&&file.receiptId===b.receiptId,'担当・受付番号を確認してください。二重の取込はできません');
 ok(b.through==='2026-12-31'&&date(Date.parse(e.at))<=b.through&&Number.isSafeInteger(b.baseLength)&&
    b.baseLength>0&&Number(e.id.split(':').pop())>b.baseLength,'配布時点の作業履歴または期間を確認してください');
 ok(Array.isArray(b.items)&&b.items.length===30,'配布件数が合いません');
 for(const key of ['url','code','productId'])ok(new Set(b.items.map(p=>p[key])).size===b.items.length,'候補の重複があります');
 const offset=second?s.staffBatch.total:0,blocked=second?s.staffBatch.blocked.slice():[];
 if(second){
  const prior=s.items.filter(k=>k.staffPick).map(k=>k.staffPick);
  ok(!b.items.some(p=>blocked.includes(p.code)||prior.some(q=>q.code===p.code||q.url===p.url||q.productId===p.productId)),
    '第1弾と重複する商品があります。追加を中止しました');
 }
 for(const [index,p] of b.items.entries()){
  validateStaffItem(p);
  let j=s.items.find(k=>k.productId===p.productId&&k.platform==='mercari');
  if(staffConflict(s,p,j)||(j?(!p.expected||j.lastEventId!==p.expected||j.stage!=='owner'||!j.saleFinished||
    j.pinpointKey||j.ownerNext||j.replyWaiting||j.identityRetired||j.code!==p.code||j.url!==p.url):
    (p.expected||s.items.some(k=>k.productId===p.productId)))){
   blocked.push(p.code);continue;
  }
  if(!j){
   j=newStaffItem(p);
   s.items.push(j);
  }
  Object.assign(j,{stage:'wait',dueAt:e.at,reason:'',staffPick:{...p,index:index+offset}});
 }
 s.staffBatch={through:b.through,blocked,total:offset+b.items.length,...(second?{second:true}:{})};return s;
}
function checkStaffPick(s,j,at){
 const p=j.staffPick;
 ok(p&&!j.staffStarted&&['wait','sale'].includes(j.stage)&&date(at)<=pickThrough(s,j),
   '開始対象外です。追加の値下げはしないでください');
 ok(nextStaffTime(j,at)<=at,'セールの待機中です。変更せず次の商品へ進んでください');
 ok(j.url===p.url&&j.productId===p.productId&&j.code===p.code&&!j.replyWaiting&&!j.identityRetired&&
   !I.issue(s,j)&&!staffConflict(s,p,j),'商品情報・他販路の状況が変わりました。保留してください');
 const c=live(s,j,at);
 ok(c.stock===1,'在庫数に変更があります。保留してください');
 if(j.stage==='sale')ok(j.target===p.target&&j.before===p.price,'金額が一致しません。保留してください');
}
function staffDue(s,rows,now){
 if(!s.staffBatch&&!s.staffImports?.length)return rows;
 for(const j of rows){
  if(!s.staffBatch&&!j.staffPick)continue;
  if(j.stage==='active'||['hold','sold','sold_elsewhere','stock_empty','reincarnating','identity_retired'].includes(j.task))continue;
  if(j.staffPick&&!j.staffStarted&&['wait','sale'].includes(j.stage)&&date(now)<=pickThrough(s,j)){
   const next=nextStaffTime(j,now);
   if(next>now){j.dueAt=stamp(next);j.task='wait';j.staffDeferred=true;}
   else j.task=j.stage==='sale'&&date(Date.parse(j.planAt))===date(now)?'sale':'inspect';
  }else if(j.staffPick&&!j.staffStarted&&j.stage==='sale')j.task='staff_expired';
  else j.task='staff_parked';
 }
 if(!s.staffBatch)return rows;
 const rank=j=>({restore:0,announce:1,sale:2,inspect:3}[j.task]??4);
 return rows.sort((a,b)=>rank(a)-rank(b)||((a.staffPick?.index??100)-(b.staffPick?.index??100)));
}

function reduceEvent(state,e,file){const s=copyForEvent(state,e);keys(e,['id','op','at','flowVersion','itemId','fileName','fileModifiedAt','sha256','latestConfirmed','catalog','saleState','identityConfirmed','conflict','currentPrice','likes','likesBand','duplicateChecked','confirmed','commentsConfirmed','price','url','reason','eligibleConfirmed','commentStatus','commentNote','endAt','normalPrice','saleRound','targetEventId','capture','incomingId','stockChecks','pinpoint','pageEvidence','decision','manualMercari','rakumaWait','doneFrom','batch']);
if(Object.hasOwn(e,'batch')||[44,45].includes(e.flowVersion))ok(e.op==='staff_batch'&&e.batch&&[44,45].includes(e.flowVersion),'配布情報が不正です');
if(Object.hasOwn(e,'doneFrom'))ok(e.doneFrom&&['execute','restore','announce'].includes(e.op),'実施記録の形式を確認してください');
if(e.flowVersion>45||(e.flowVersion===43&&!['owner_resolve','owner_choice'].includes(e.op)))throw Error('この履歴は新しい版で作成されています。一時保存して再読み込みしてください。');
if(Object.hasOwn(e,'rakumaWait'))ok(e.flowVersion===41&&e.rakumaWait===1&&['inspect','old_sale_next'].includes(e.op),'価格維持記録の版を確認してください');
if(Object.hasOwn(e,'manualMercari'))ok(((e.op==='inspect'&&e.saleState==='selling')||(e.op==='old_sale_next'&&e.flowVersion>=40))&&e.flowVersion>=40&&e.manualMercari&&['none',undefined].includes(e.commentStatus)&&e.identityConfirmed===true&&e.conflict===false,'メルカリの比較価格は販売中の確認時だけ入力できます');const at=Date.parse(e.at);ok(Number.isFinite(at),'操作日時が不正です');
if(e.op==='staff_batch')return installStaffBatch(s,e,file);
if(e.op==='policy'){ok([17,19,23].includes(e.flowVersion),'未対応の運用更新です');applyPolicy17(s,e);if(e.flowVersion>=23&&s.csv){const old=s.csv.catalog;s.csv.catalog=B.catalog(old,Date.parse(s.csv.at));const changed=new Set(old.filter((c,i)=>c.price!==s.csv.catalog[i].price).map(c=>c.shopItemId));for(const k of s.items)if(changed.has(k.productId)&&['price','sale','list'].includes(k.stage)){k.stage='wait';k.dueAt=e.at;delete k.target;delete k.before;k.reason='Shops通常価格の保護を反映しました。再確認してください。';}}s.policyVersion=e.flowVersion;return s;}
if(e.op==='csv'){ok(typeof e.fileName==='string'&&/^product_data_.*\.csv$/i.test(e.fileName)&&/^[a-f0-9]{64}$/.test(e.sha256)&&e.latestConfirmed===true,'CSVの最新確認が必要です');ok(Number.isFinite(Date.parse(e.fileModifiedAt)),'ファイル更新日時がありません');ok(Date.parse(e.fileModifiedAt)>=Date.parse(file.source.modifiedTime)-2000,'開始用JSONより古いCSVです');ok(Array.isArray(e.catalog)&&e.catalog.length<=10000,'CSV形式が違います');const eligible=new Set(s.items.map(j=>j.productId));for(const c of e.catalog){keys(c,['code','shopItemId','title','price','displayPrice','stock','brand','hashtags','descriptionCodes']);ok((c.descriptionCodes===undefined||Array.isArray(c.descriptionCodes)&&c.descriptionCodes.length<=50&&c.descriptionCodes.every(v=>typeof v==='string'&&/^[A-E]\d+(?:_\d+)*$/.test(v)))&&(c.brand===undefined||typeof c.brand==='string')&&(c.hashtags===undefined||Array.isArray(c.hashtags)&&c.hashtags.every(t=>typeof t==='string'&&/^#[\p{L}\p{N}_]+$/u.test(t))),'ブランド・タグの形式が違います');ok((e.flowVersion>=32||eligible.has(c.shopItemId))&&typeof c.shopItemId==='string'&&typeof c.code==='string'&&typeof c.title==='string'&&(c.price===null||price(c.price))&&(c.displayPrice===undefined||c.displayPrice===null||price(c.displayPrice))&&(c.stock===null||Number.isFinite(c.stock)&&c.stock>=0),'CSV対象外の情報です');}s.csv=clone(e);if(e.flowVersion>=23||s.policyVersion>=23)s.csv.catalog=B.catalog(s.csv.catalog,at);applyPolicy17(s,e);return s;}

if(e.op==='pinpoint_start'){
 ok(file.assignee==='OWNER'&&e.flowVersion>=31&&e.confirmed===true,'オーナーの実施記録だけ登録できます');
 const v=e.pinpoint;keys(v,['key','code','productId','title','url','startedAt','normalPrice','salePrice','endAt','round','catalog']);
 ok(typeof v.key==='string'&&/^\d{4}-\d{2}-\d{2}:m\d+$/.test(v.key)&&/^[A-E]\d+(?:_\d+)*$/.test(v.code)&&typeof v.productId==='string'&&/^[A-Za-z0-9]+$/.test(v.productId)&&typeof v.title==='string'&&v.title.length>0,'ピンポイントの商品情報が不正です');
 ok(urlOK(v.url,'mercari')&&new URL(v.url).pathname==='/item/'+v.key.split(':')[1],'商品URLが一致しません');
 ok(price(v.normalPrice)&&price(v.salePrice)&&v.salePrice<v.normalPrice&&Number.isFinite(Date.parse(v.startedAt))&&Date.parse(v.startedAt)<=at&&Date.parse(v.endAt)>Date.parse(v.startedAt)&&[0,1,2].includes(v.round),'開始時の価格・期限・回数を確認してください');
 const found=s.items.filter(k=>k.platform==='mercari'&&(k.code===v.code||k.productId===v.productId||k.url===v.url));
 ok(found.length<=1,'同じ商品の作業が複数あります');let item=found[0];
 if(item?.pinpointKey===v.key){ok(item.pinpointStartedAt===v.startedAt,'実施記録が競合しています');return s;}
 ok(!item?.staffPick,'追加JSONに登録済みです。オーナーの作業画面から確認してください');
  ok(!item||item.code===v.code&&item.productId===v.productId&&(!item.url||item.url===v.url),'通常作業と商品の紐付けが一致しません');
 ok(!item||['wait','price','sale','list'].includes(item.stage),'通常作業が開催中・確認待ちです。重ねて登録しません');
 fresh(s,at);const c=v.catalog;keys(c,['code','shopItemId','title','price','displayPrice','stock','brand','hashtags']);
 ok(c.code===v.code&&c.shopItemId===v.productId&&typeof c.title==='string'&&(c.price===null||price(c.price))&&(c.displayPrice===undefined||c.displayPrice===null||price(c.displayPrice))&&(c.stock===null||Number.isFinite(c.stock)),'最新CSVの商品照合に失敗しました');
 const before=item?clone(item):null;
 if(!item){item={id:e.itemId,code:v.code,productId:v.productId,title:v.title,platform:'mercari',listedAt:v.startedAt,dueAt:v.startedAt,historyRef:'owner-pinpoint',round:0,saleCount:0,priceCount:0,legacySaleCount:0,countsKnown:false,previousKind:null};ok(!s.items.some(k=>k.id===item.id),'作業IDが重複しています');s.items.push(item);}
 ok(item.id===e.itemId,'作業IDが一致しません');
 if(!s.csv.catalog.some(k=>k.shopItemId===c.shopItemId))s.csv.catalog.push(clone(c));product(s,item);
 const round=item.countsKnown?item.saleCount+1:v.round;ok(round<=2,'通常セールの回数を確認してください');
 Object.assign(item,{stage:'active',url:v.url,normalPrice:v.normalPrice,salePrice:v.salePrice,endAt:v.endAt,round,saleCount:round,legacySaleCount:Math.max(item.legacySaleCount||0,round),countsKnown:round>0,unknownRound:round===0,announced:false,saleFinished:false,saleMode:'normal',salePolicy:'percent-accessory-v1',planVersion:31,lastEventId:e.id,pinpointKey:v.key,pinpointStartedAt:v.startedAt,pinpointBefore:before,lastCompleted:{id:e.id,kind:'sale',price:v.salePrice,url:v.url,at:v.startedAt}});
 for(const k of ['rescheduledSale','rescheduledExpired','originalEndAt','reason','target','before','replyPriority','ownerPriority'])delete item[k];return s;
}
if(e.op==='pinpoint_cancel'){
 ok(file.assignee==='OWNER'&&e.confirmed===true,'オーナーの訂正だけ行えます');const item=s.items.find(k=>k.id===e.itemId);
 ok(item?.pinpointKey&&item.stage==='active'&&item.lastEventId===e.targetEventId,'後続の作業があります。通常作業で確認してください');
 const before=item.pinpointBefore;s.items=before?s.items.map(k=>k.id===item.id?clone(before):k):s.items.filter(k=>k.id!==item.id);if(!before)s.firstProcessed=s.firstProcessed.filter(id=>id!==item.id);return s;
}
if(e.op==='identity_resolve'){ok(e.flowVersion>=32,'商品情報訂正の版が不正です');return I.apply(s,e.decision,file.assignee,e.at);}
if(e.op==='identity_report'){const j=s.items.find(k=>k.id===e.itemId);ok(j&&I.issue(s,j),'商品情報の確認対象ではありません');const v=I.evidence(e.pageEvidence,j);(s.identityReports||={})[j.id]={at:e.at,evidence:v,issue:I.issue(s,j)};return s;}
if(e.op==='identity_correct')return correctIdentity(s,e,file);
const j=s.items.find(j=>j.id===e.itemId);ok(j,'指示外の商品です');
if(s.staffBatch||j.staffPick?.batchId){
 if(['inspect','execute'].includes(e.op)){
  checkStaffPick(s,j,e.doneFrom?Date.parse(e.doneFrom.startedAt):at);
  if(e.op==='execute')ok(j.stage==='sale','通常作業は休止しています');
 }
 if(j.staffPick&&e.url&&e.op!=='hold')ok(e.url===j.staffPick.url,'配布された商品ページを確認してください');
 ok(!['old_sale_next','adopt','reschedule_sale','listing_price_skip','capacity_skip','capacity_delete','capacity_pause','listing_skip'].includes(e.op),'通常作業は休止しています');
}
if(e.flowVersion===43&&e.op==='owner_resolve'){
 ok(file.assignee==='OWNER'&&e.saleState==='sold'&&Object.hasOwn(soldChannels,e.decision)&&e.confirmed===true&&e.identityConfirmed===true,'売却を確認した販路を選んでください');
 ok(!j.identityRetired&&!s.items.some(k=>k.productId===j.productId&&(k.stage==='sold'||k.identityRetired||k.code!==j.code)),'同じ商品の売却記録・管理番号を確認してください');
 ok(e.targetEventId===(j.lastEventId||'')&&e.url===(j.url||''),'商品情報が変わりました。確認し直してください');
 s.reportUndo={eventId:e.id,itemId:j.id,items:clone(state.items.filter(k=>k.productId===j.productId)),firstProcessed:clone(state.firstProcessed)};
 // A confirmed sale can be on a channel outside this receipt. Retain the
 // source links and record where it sold without inventing a listing.
 for(const k of s.items.filter(k=>k.productId===j.productId)){
  k.stage=k.id===j.id?'sold':'hold';k.reason='この商品の売却報告あり。別販路は要確認';
  delete k.replyPriority;delete k.replyWaiting;delete k.ownerNext;k.lastEventId=e.id;
 }
 j.soldVia=e.decision;
 return s;
}
if(['owner_choice','owner_choice_cancel'].includes(e.op)){
 ok(e.flowVersion>=38&&file.assignee==='OWNER'&&ownerChoiceAvailable(j),'次の販売方法はオーナーが選びます');
 if(e.op==='owner_choice_cancel'){
  ok(j.ownerNext?.before,'選び直す予定がありません');const before=clone(j.ownerNext.before);
  for(const key of Object.keys(j))delete j[key];Object.assign(j,before);return s;
 }
 if(j.stage==='wait')ok(e.flowVersion===43&&pinpointChoice(j,at),'ピンポイントセールの終了記録を確認してください');
 ok(['sale','price','relist'].includes(e.decision)&&e.confirmed===true,'次の販売方法を選んでください');
 live(s,j,at);ok(!I.issue(s,j)&&!s.items.some(k=>k.productId===j.productId&&(k.stage==='sold'||replyBlocks(k,j)||k.stage==='reincarnating')),'商品情報・販売状態を確認してください');
 if(e.flowVersion===43)ok(!pinpointLimit(j,e.decision),'実施回数の上限です。別の方法を選んでください');
 const before=clone(j.ownerNext?.before||j);
 for(const key of Object.keys(j))delete j[key];Object.assign(j,before);
 j.ownerNext={method:e.decision,at:e.at,before};
 if(e.decision==='relist'){j.stage='owner';j.reason='写真撮り直し・転生出品の予定を保存しました。まだ出品は完了していません。';return s;}
 ok(e.identityConfirmed===true&&e.conflict===false&&urlOK(e.url,j.platform),'販売中の商品ページと商談なしを確認してください');
 const p=ownerChoiceProposal(j,e.decision,e.currentPrice);
 j.stage=e.decision;j.url=e.url;j.target=p.target;j.before=e.currentPrice;j.planAt=e.at;j.planVersion=38;j.saleMode='normal';j.salePolicy='percent-accessory-v1';j.ownerNext.rate=p.rate;j.reason='';
 delete j.priceAlignKind;delete j.priceAlignBasis;delete j.priceAlignMaintain;delete j.priceAlignManual;delete j.oldSaleBasis;delete j.restartSale;return s;
}
if(e.flowVersion>=32){
 if(j.identityRetired)ok(['hold','url'].includes(e.op),'別商品と確認された旧作業は再開できません');
 if(['inspect','execute','announce','restore','adopt','old_sale_next','reschedule','capacity_skip','capacity_pause','capacity_delete','listing_price_skip','listing_skip'].includes(e.op))ok(!I.issue(s,j),'商品情報が最新CSVと一致しません。価格・コメントを変更せずオーナーへ報告してください');
 if(e.op==='hold'&&e.saleState!=='shops_empty'){const v=I.evidence(e.pageEvidence,j);if(v.status==='page')ok(e.url===v.url,'報告URLと記録URLが一致しません');}
}
if(e.op==='capture'){const c=captureEvent(j,e.capture,at).capture;(s.observations||={})[j.id]={...c,recordedAt:e.at,shopProductId:j.productId,managementNo:j.code};return s;}if(e.op==='correct_status'){const r=(s.statusRecords||[]).find(r=>r.eventId===e.targetEventId);ok(r&&!r.cancelled&&r.after.some(k=>k.id===e.itemId)&&e.confirmed===true,'訂正する記録を選んでください');ok(r.after.every(k=>JSON.stringify(s.items.find(x=>x.id===k.id))===JSON.stringify(k)),'この商品には後続の変更があります。後続の記録を確認してから訂正してください');const ids=new Set(r.before.map(k=>k.id));s.items=s.items.map(k=>r.before.find(x=>x.id===k.id)||k);s.firstProcessed=s.firstProcessed.filter(id=>!ids.has(id)).concat(r.processed);r.cancelled=true;delete s.reportUndo;return s;}if(e.op==='undo_report'){const u=s.reportUndo;ok(u&&u.eventId===e.targetEventId&&u.itemId===e.itemId,'取り消せる直前の報告がありません');s.items=s.items.map(k=>u.items.find(x=>x.id===k.id)||k);s.firstProcessed=u.firstProcessed;delete s.reportUndo;return s;}if(e.op==='old_sale_next'){if(e.flowVersion>=24){ok(urlOK(e.url,j.platform),'商品URLを入力してください');j.url=e.url;}ok(['mercari','rakuma'].includes(j.platform)&&!['sold','reincarnating','unlisted'].includes(j.stage)&&!isStockEmpty(j),'古いセールの確認対象ではありません');ok(j.stage!=='active'||at>=Date.parse(j.endAt),'開催中のセールは終了後に確認してください');const c=live(s,j,at);const percent=e.flowVersion>=28;const appeal=e.flowVersion>=26&&j.platform==='mercari',modern=percent||appeal;ok((modern?price(e.currentPrice):price(c.price)&&e.currentPrice===c.price)&&e.confirmed===true&&e.commentsConfirmed===true,'価格と古いコメント削除を確認してください');if(percent)saleLikes(e,c);else ok((appeal?['0','1+']:['0-2','3+']).includes(e.likesBand),'いいね数を選んでください');j.stage='wait';j.dueAt=e.at;j.normalPrice=modern?e.currentPrice:c.price;j.previousKind='sale';j.previousSaleMode='normal';j.saleFinished=true;j.saleCount=Math.max(1,j.saleCount||0);j.legacySaleCount=Math.max(1,j.legacySaleCount||0);j.reason='';delete j.replyWaiting;delete j.replyPriority;delete j.ownerPriority;delete j.replyResume;const inner={...e,op:'inspect',flowVersion:e.flowVersion>=40&&j.platform==='rakuma'?e.flowVersion:e.flowVersion>=37?37:percent?28:appeal?26:17,saleState:'selling',identityConfirmed:true,conflict:false,commentStatus:'none'};
const next=reduce(s,inner,file);
if(planFacts.has(inner))planFacts.set(e,planFacts.get(inner));
const planned=next.items.find(k=>k.id===j.id);if(!modern)planned.oldSaleBasis=c.price;return next;}if(e.op==='reincarnating'){ok(e.confirmed===true&&j.stage!=='sold'&&j.stage!=='reincarnating','転生出品中の確認が必要です');s.reportUndo={eventId:e.id,itemId:j.id,items:clone(state.items.filter(k=>k.productId===j.productId)),firstProcessed:clone(state.firstProcessed)};for(const k of s.items.filter(k=>k.productId===j.productId&&k.stage!=='sold')){k.stage='reincarnating';k.reason='転生出品中・作業終了';delete k.replyWaiting;delete k.replyPriority;delete k.ownerPriority;k.lastEventId=e.id;if(!s.firstProcessed.includes(k.id))s.firstProcessed.push(k.id);}return s;}delete s.reportUndo;if(['url','execute','announce','restore'].includes(e.op)&&e.url){ok(urlOK(e.url,j.platform),'この販路の商品URLを入力してください');if(!(e.op==='execute'&&j.stage==='list'&&e.doneFrom)){j.url=e.url;if(j.lastCompleted)j.lastCompleted.url=e.url;}}if(e.op==='url'){ok(urlOK(e.url,j.platform),'この販路の商品URLを入力してください');return s;}if(e.op==='correct'){ok(j.lastCompleted&&j.lastCompleted.id===e.targetEventId&&j.lastEventId===e.targetEventId,'後続作業がある記録はここで訂正できません');ok(e.confirmed===true&&price(e.price),'訂正する実施価格を入力してください');ok((!e.url&&!(j.lastCompleted.kind==='list'&&j.platform==='yahoo_flea'))||urlOK(e.url,j.platform),'この販路の商品URLを入力してください');j.lastCompleted={...j.lastCompleted,price:e.price,url:e.url||'',correctedAt:e.at};if(j.lastCompleted.adjustment)j.normalPrice=e.price;j.url=e.url||'';if(j.stage==='active'&&j.lastCompleted.kind==='sale')j.salePrice=e.price;return s;}if(e.op==='reply_report'){ok(j.stage==='hold'&&j.replyWaiting&&e.confirmed===true,'返信待ちの報告を確認してください');j.replyReported=true;return s;}if(e.op==='reply_resume'){ok(j.stage==='hold'&&j.replyWaiting&&j.replyReported&&e.confirmed===true&&typeof e.reason==='string'&&e.reason.trim(),'Chatworkの返信内容を入力してください');const restored=clone(j.replyResume);ok(restored,'再開する作業がありません');Object.assign(j,restored,{url:j.url,replyWaiting:false,replyPriority:true,replyInstruction:e.reason.trim(),reason:''});delete j.replyResume;return s;}if(e.op==='owner_resolve'){ok(file.assignee==='OWNER'&&j.stage==='owner'&&e.confirmed===true,'オーナー担当の判断待ち商品だけ処理できます');ok(['missing','sold','shops_empty','selling'].includes(e.saleState),'確認結果を選んでください');if(['sold','selling'].includes(e.saleState))ok(urlOK(e.url,j.platform),'この販路の商品URLを入力してください');if(e.saleState==='shops_empty')ok(e.identityConfirmed===true,'Shopsの商品管理画面で数量0を確認してください');s.reportUndo={eventId:e.id,itemId:j.id,items:clone(state.items.filter(k=>k.productId===j.productId)),firstProcessed:clone(state.firstProcessed)};j.lastEventId=e.id;if(e.saleState==='missing'){j.stage='unlisted';j.reason='オーナーが未出品を確認・記録済み。';}else if(e.saleState==='sold'){j.url=e.url;for(const k of s.items.filter(k=>k.productId===j.productId)){k.stage=k.id===j.id?'sold':'hold';k.reason='この商品の売却報告あり。別販路は要確認';}}else if(e.saleState==='shops_empty'){recordStockChecks(s,j,e);for(const k of s.items.filter(k=>k.productId===j.productId&&k.stage!=='sold')){k.stage='hold';k.reason='Shops在庫なし';}}else{j.url=e.url;j.stage='wait';j.dueAt=e.at;j.reason='';}if(e.flowVersion>=38)delete j.ownerNext;return s;}if(e.op==='execute'&&j.stage==='wait'&&j.rakumaSkip?.legacy){
 // Recover only a confirmed, same-day v37–40 execution of the precise old plan.
 // The ordinary execute checks below (stock, counts, identity, date) still apply.
 const l=j.rakumaSkip.legacy,target=Math.floor(l.price*95/10000)*100;
 ok(j.platform==='rakuma'&&j.lastEventId===l.id&&j.priceAlignMaintain===l.at&&
  [37,38,39,40].includes(e.flowVersion)&&e.confirmed===true&&e.price===target&&price(target)&&
  date(at)===date(Date.parse(l.at))&&j.url===l.url&&(!e.url||e.url===l.url)&&!j.replyPriority&&!j.replyWaiting,
  '旧版の値下げ実績が価格維持の記録と一致しません。履歴を確認してください');
 Object.assign(j,{stage:'price',saleMode:'normal',salePolicy:'percent-accessory-v1',target,before:l.price,planAt:l.at,planVersion:37,planLikes:l.likes,reason:''});
 delete j.rakumaSkip;delete j.priceAlignMaintain;delete j.oldSaleBasis;
}
const done=e.doneFrom?completedFact(s,j,e,at):null;
const planTime=done?Date.parse(done.startedAt):at;
j.lastEventId=e.id;ok(!['sold','owner','hold','unlisted','reincarnating'].includes(j.stage),'終了・保留済みの仕事は変更しません');
if(['capacity_skip','capacity_pause','capacity_delete'].includes(e.op)){
 const incoming=e.op==='capacity_skip'?j:s.items.find(k=>k.id===e.incomingId);
 ok(incoming?.platform==='yahoo_flea'&&incoming.stage==='list'&&date(Date.parse(incoming.planAt))===date(at),'Yahoo!フリマの新規出品予定を再確認してください');
 const modern=e.flowVersion>=29,latest=e.flowVersion>=31,threshold=latest?YAHOO_SKIP_PRICE:modern?YAHOO_PRIORITY_PRICE:10000;
 const basis=modern?yahooCapacityPrice(s,incoming,at):incoming.target;
 live(s,incoming,at);
 ok(price(incoming.target)&&e.confirmed===true,'出品予定額と上限を確認してください');
 if(e.op==='capacity_skip'){
  ok(!s.items.some(k=>k.capacityReleasedFor===incoming.id),'この商品の枠はすでに空けています。出品を続けてください');
  ok(latest?basis<=threshold:basis<threshold,'この価格ではスキップできません。出品基準を確認してください');
  j.reason='出品上限でスキップ（'+(modern?'Shopsセール前価格 ':'Yahoo!フリマ予定額 ')+basis.toLocaleString('ja-JP')+'円）';
 }else{
  ok((latest?basis>threshold:basis>=threshold)&&!s.items.some(k=>k.capacityReleasedFor===incoming.id),'この出品用に追加で枠を空ける必要はありません');
  const candidate=yahooCapacityCandidates(s,incoming).find(r=>r.item.id===j.id);
  ok(candidate&&candidate.capture.url===e.url,'枠を空ける候補を再確認してください');
  ok(e.op!=='capacity_delete'||modern,'削除記録の形式を確認してください');
  j.capacityReleasedFor=incoming.id;
  j.capacityRemoval=e.op==='capacity_delete'?'deleted':'paused';
  j.capacitySourceUrl=e.url;
  j.url=e.op==='capacity_delete'?'':e.url;
  j.reason='出品上限のため'+(e.op==='capacity_delete'?'削除済み':'公開停止済み')+'（'+incoming.code+' の出品枠）';
 }
 j.stage='unlisted';
 return s;
}
if(e.op==='listing_skip'){
 ok(e.flowVersion>=35&&j.platform==='yahoo_flea'&&(j.stage==='list'||e.flowVersion>=36&&e.saleState==='listing_skip'&&['wait','price'].includes(j.stage))&&e.confirmed===true,'Yahoo!フリマの新規出品だけスキップできます');
 ok(typeof e.reason==='string'&&e.reason.trim()&&e.reason.length<=300,'出品見送りの理由を確認してください');
 j.stage='unlisted';j.reason=e.reason.trim();j.listingSkipped={eventId:e.id,at:e.at,assignee:file.assignee,reason:j.reason};return s;
}
if(e.op==='listing_price_skip'){
 ok(e.flowVersion>=31&&j.platform==='yahoo_flea'&&j.stage==='list'&&e.confirmed===true,'新規出品のスキップを確認してください');
 const basis=yahooCapacityPrice(s,j,at);ok(basis<=YAHOO_SKIP_PRICE,'Shopsセール前価格1万円以下が対象です');
 j.stage='unlisted';j.reason='新規出品スキップ（Shopsセール前価格 '+basis.toLocaleString('ja-JP')+'円・1万円以下）';return s;
}
if(e.op==='hold'&&e.saleState==='listing_deleted'){
 ok(e.flowVersion>=34&&j.platform==='yahoo_flea'&&['wait','price','active'].includes(j.stage),'登録済みYahoo!フリマの値下げ対象だけ記録できます');
 ok(e.confirmed===true&&urlOK(j.url,j.platform)&&e.url===j.url,'登録済み商品URLを開いて商品がないことを確認してください');
 ok(e.pageEvidence?.status==='page'&&e.pageEvidence.url===j.url,'削除を確認した登録済みURLを残してください');
 s.reportUndo={eventId:e.id,itemId:j.id,items:clone([state.items.find(k=>k.id===j.id)]),firstProcessed:clone(state.firstProcessed)};
 j.stage='unlisted';j.reason='登録済みYahoo!フリマ商品ページに商品がないため削除済みとして記録';j.deletedListing={eventId:e.id,at:e.at,url:e.url};j.reportPageEvidence=clone(e.pageEvidence);return s;
}
if(e.op==='hold'){if(e.flowVersion>=32&&e.saleState!=='shops_empty')j.reportPageEvidence=I.evidence(e.pageEvidence,j);if(e.flowVersion>=20&&e.url){ok(urlOK(e.url,j.platform),'保留の商品URLを確認してください');j.url=e.url;}s.reportUndo={eventId:e.id,itemId:j.id,items:clone(state.items.filter(k=>k.productId===j.productId)),firstProcessed:clone(state.firstProcessed)};ok(typeof e.reason==='string'&&e.reason.trim()&&e.reason.length<=300,'保留理由を入力してください');if(e.flowVersion>=18&&e.saleState==='customer_pending'){ok(e.confirmed===true&&urlOK(e.url,j.platform),'対応待ちの商品URLと確認が必要です');j.url=e.url;for(const k of s.items.filter(k=>k.productId===j.productId&&!['sold','owner','unlisted'].includes(k.stage))){k.stage='hold';k.reason='購入希望・値下げ依頼あり。オーナーへ引継ぎ済み。スタッフ作業終了。';}return s;}if(e.flowVersion>=16&&e.saleState==='shops_empty'){ok(e.confirmed===true,'Shops在庫を確認してください');recordStockChecks(s,j,e);for(const k of s.items.filter(k=>k.productId===j.productId&&!['sold','owner','unlisted'].includes(k.stage))){k.stage='hold';k.reason='Shops在庫なし';}return s;}if(e.flowVersion>=21&&e.saleState==='owner_reply_wait'){j.replyResume=clone(state.items.find(k=>k.id===j.id));j.replyWaiting=true;j.replyPriority=true;j.replyReported=false;}j.stage='hold';j.reason=e.reason;return s;}
if(e.op==='sold'){s.reportUndo={eventId:e.id,itemId:j.id,items:clone(state.items.filter(k=>k.productId===j.productId)),firstProcessed:clone(state.firstProcessed)};if(e.flowVersion>=16){ok(urlOK(e.url,j.platform),'売却を確認した販路の商品URLを入力してください');j.url=e.url;}ok(e.confirmed===true,'売却状態を確認してください');for(const k of s.items.filter(k=>k.productId===j.productId)){k.stage=k.id===j.id?'sold':'hold';k.reason='この商品の売却報告あり。別販路は要確認';}return s;}
if(e.op==='adopt'){
 delete j.startOnly;delete j.rakumaSkip;
 ok(j.stage==='wait','既存セールの引継ぎは未着手時のみです');fresh(s,at);product(s,j);ok(e.confirmed===true&&e.identityConfirmed===true&&urlOK(e.url,j.platform),'既存セールの商品ページと同一商品を確認してください');ok(price(e.normalPrice)&&price(e.currentPrice)&&e.normalPrice>e.currentPrice,'根拠のある元値と現在のセール価格を入力してください');ok(Number.isFinite(Date.parse(e.endAt))&&['sale','eve','expired'].includes(e.commentStatus)&&[0,1,2].includes(e.saleRound),'セール終了日時と回数を確認してください');j.url=e.url;j.normalPrice=e.normalPrice;j.salePrice=e.currentPrice;j.endAt=e.endAt;j.round=e.saleRound;j.saleCount=e.saleRound;j.legacySaleCount=e.saleRound;j.countsKnown=e.saleRound>0;j.unknownRound=e.saleRound===0;j.stage='active';j.announced=e.commentStatus==='eve';j.adoptedAt=e.at;j.commentNote=String(e.commentNote||'').slice(0,300);return s;
}
if(e.op==='inspect'&&j.staffPick){
 const p=j.staffPick;
 if(e.saleState!=='selling'||e.identityConfirmed!==true||e.conflict!==false||e.commentStatus!=='none'||
    e.url!==p.url||e.currentPrice!==p.price||e.eligibleConfirmed!==true||
    !(e.likesBand===saleThreshold(product(s,j))+'+'||Number.isSafeInteger(e.likes)&&e.likes>=saleThreshold(product(s,j)))){
  j.stage='hold';j.reason='ピンポイント見送り。販売状態・商品URL・価格・いいね・コメントを確認してください。変更不要';return s;
 }
 Object.assign(j,{stage:'sale',before:p.price,target:p.target,normalPrice:p.price,planAt:e.at,planVersion:39,
   saleMode:'normal',salePolicy:'percent-accessory-v1',saleFinished:false,reason:'',restartSale:false});
 delete j.startOnly;delete j.oldSaleBasis;return s;
}
if(e.op==='inspect'){
 const previousSkip=j.rakumaSkip;
 if(previousSkip){delete j.rakumaSkip;delete j.priceAlignMaintain;j.reason='';}
 let rakumaBasis=null,normalAtPlan=null;
 if(e.url){ok(urlOK(e.url,j.platform),'この販路の商品URLを入力してください');j.url=e.url;}
 ok(['wait','price','sale','list'].includes(j.stage)&&at>=Date.parse(j.dueAt),'確認期限前です');fresh(s,at);product(s,j);const restart=e.flowVersion>=22&&e.saleState==='relisting';if(restart)ok(['mercari','rakuma'].includes(j.platform)&&e.commentsConfirmed===true,'掲載終了コメントを削除してから進んでください');j.restartSale=restart;ok(['selling','missing','unknown'].includes(e.saleState)||restart,'販売状態を選んでください');
 const commentReasons={sale:'セール中',eve:'セール中・終了前日案内',expired:'終了処理の確認が必要',closing:'掲載終了対応中',unknown:'コメント・販売状態不明'};if(e.commentStatus&&e.commentStatus!=='none'){ok(Object.hasOwn(commentReasons,e.commentStatus),'コメント状態を選んでください');j.stage='hold';j.reason=commentReasons[e.commentStatus];j.commentNote=String(e.commentNote||'').slice(0,300);return s;}if(j.dateBasis==='shops'&&e.saleState==='selling')ok(e.commentStatus==='none','セール・掲載終了コメントの状態を選んでください');
 if(e.identityConfirmed!==true||e.conflict!==false||e.saleState==='unknown'){j.stage='hold';j.reason='商品同定・販売状態・競合の確認不足';return s;}
 const c=live(s,j,at);
 if(e.saleState==='missing'){if(e.flowVersion>=31&&j.platform==='yahoo_flea'&&e.duplicateChecked===true&&yahooCapacityPrice(s,j,at)<=YAHOO_SKIP_PRICE){j.stage='unlisted';j.reason='新規出品スキップ（Shopsセール前価格1万円以下）';return s;}if(e.flowVersion>=14&&j.platform==='mercari'){j.stage='unlisted';j.reason='未出品として記録済み。';return s;}if(e.flowVersion>=8&&j.platform==='mercari'){j.stage='owner';j.reason='メルカリ出品が見つからないためスタッフ作業終了。オーナー確認。';return s;}if(!(j.platform==='yahoo_flea'||(e.flowVersion>=7&&j.platform==='rakuma'))||e.duplicateChecked!==true){j.stage='hold';j.reason='未出品を確認できません。重複検索が必要';return s;}const p=listingPrice(j,c,e.flowVersion);// A listing is a new instruction, never an outstanding price alignment.
delete j.priceAlignKind;delete j.priceAlignBasis;delete j.priceAlignManual;delete j.oldSaleBasis;
j.stage='list';j.target=p;j.before=null;j.planAt=e.at;j.planVersion=e.flowVersion;return s;}
 ok(price(e.currentPrice),'現在価格が不明です');
 if(e.flowVersion>=37){
  delete j.priceAlignKind;delete j.priceAlignBasis;delete j.priceAlignMaintain;delete j.priceAlignManual;
  if(!restart&&e.saleState==='selling'&&['rakuma','yahoo_flea'].includes(j.platform)){
   const refs=crossPriceBasis(s,j,at,e.flowVersion,e.manualMercari);
   const d=decisionFromBasis(j,e.currentPrice,refs);
   if(j.platform==='rakuma'){normalAtPlan=refs.normalTarget;if(e.flowVersion===41)rakumaBasis=normalAtPlan;}
   if(d){
    if(d.kind==='maintain'){j.yahooPriceReviewCount=d.round;j.stage='wait';j.dueAt=stamp(at+5*DAY);j.priceAlignMaintain=e.at;j.reason='比較先と同額以下のため価格を維持しました。次回も現在の価格を比較します。';return s;}
    j.stage='price';j.saleMode='normal';j.salePolicy='cross-price-align-v1';j.target=d.target;j.before=e.currentPrice;j.planAt=e.at;j.planVersion=37;
    if(e.manualMercari)j.priceAlignManual=clone(e.manualMercari);
    j.priceAlignKind=d.kind;j.priceAlignBasis=d.refs;j.reason='';delete j.oldSaleBasis;return s;
   }
  }
 }
 // New events only: old sales and immutable staff history keep their original rules.
 if(e.flowVersion>=28&&['mercari','rakuma'].includes(j.platform)){
   const likes=saleLikes(e,c),saleEligible=restart||likes>=saleThreshold(c);
   if(!restart&&(!j.countsKnown||j.saleCount>=2||(!saleEligible&&j.priceCount>=2))){
     j.stage='owner';j.reason=!j.countsKnown?'過去の作業回数が不明です。オーナー確認。':j.saleCount>=2?'セール2回実施済み。次の施策をオーナーへ。':'通常値下げ2回実施済み。追加値下げせずオーナー判断。';return s;
   }
   const rate=!saleEligible?5:j.saleCount>=1?(e.currentPrice<30000?15:10):(e.currentPrice<30000?10:5);
   const target=Math.floor(e.currentPrice*(100-rate)/10000)*100;
   if(!price(target)||target>=e.currentPrice){j.stage='owner';j.reason='通常ルールで値下げできません。価格を維持してオーナー確認。';return s;}
   if(!saleEligible&&rakumaBasis!==null&&target*100<=rakumaBasis*95){
     skipRakumaDrop(s,j,e,c,at,rakumaBasis,previousSkip);return s;
   }
   if(normalAtPlan!==null)planFacts.set(e,{product:j.productId,code:j.code,url:j.url,stage:saleEligible?'sale':'price',target,normal:normalAtPlan,threshold:saleThreshold(c)});
   j.stage=saleEligible?'sale':'price';j.saleMode='normal';j.salePolicy='percent-accessory-v1';j.target=target;j.before=e.currentPrice;j.planAt=e.at;j.planVersion=e.flowVersion>=37?37:28;j.planLikes=likes;j.reason='';delete j.oldSaleBasis;return s;
 }
 if(e.flowVersion>=26&&j.platform==='mercari'){
   const likes=Object.hasOwn(e,'likesBand')?(e.likesBand==='0'?0:['1+','3+'].includes(e.likesBand)?1:null):e.likes;
   ok(Number.isSafeInteger(likes)&&likes>=0,'いいね数を選んでください（0件／1件以上）');
   if(!restart&&(!j.countsKnown||j.saleCount>=2)){j.stage='owner';j.reason=!j.countsKnown?'過去の作業回数が不明です。オーナー確認。':'セール2回実施済み。次の施策をオーナーへ。';return s;}
   if(likes===0&&(j.priceCount>=1||j.zeroLikeDropDone)){j.stage='owner';j.reason='値下げ後もいいね0件。価格を維持し、写真・タイトルを見直してください。';return s;}
   const discount=likes===0||e.currentPrice<10000?500:e.currentPrice<30000?1000:2000;
   const target=e.currentPrice-discount;
   if(!price(target)){j.stage='owner';j.reason='500円以上下げると販売可能な価格の下限を割ります。価格を維持してオーナー確認。';return s;}
   j.stage=likes>=1?'sale':'price';j.saleMode='normal';j.salePolicy='appeal-v1';j.target=target;j.before=e.currentPrice;j.planAt=e.at;j.planVersion=26;j.planLikes=likes;j.reason='';delete j.oldSaleBasis;return s;
 }
const yahoo17=e.flowVersion>=17&&j.platform==='yahoo_flea';let priceLimit=j.priceCount>=(yahoo17?3:2);if(e.flowVersion>=10&&priceLimit&&j.platform!=='yahoo_flea'&&j.countsKnown&&j.saleCount<2){if(j.previousKind==='sale'&&e.flowVersion<11)priceLimit=false;else{if(Object.hasOwn(e,'likesBand')){ok(['0-2','3+'].includes(e.likesBand),'いいね数を選んでください');priceLimit=e.likesBand!=='3+';}else{ok(Number.isSafeInteger(e.likes)&&e.likes>=0,'いいね未取得を0件にはできません');priceLimit=e.likes<3;}}}if(!restart&&e.flowVersion>=3&&(!j.countsKnown||priceLimit||j.saleCount>=2)){j.stage='owner';j.reason=yahoo17&&j.countsKnown&&j.priceCount>=3?'3回値下げ済み・オーナー再出品':!j.countsKnown?'過去の値下げ・セール回数を確定できません。オーナー確認。':j.priceCount>=2?'通常値下げ2回実施済み。追加値下げせずオーナー判断。':'セール2回実施済み。追加セールせずオーナー判断。';return s;}if(!restart&&!yahoo17&&(e.flowVersion>=2?j.legacySaleCount:j.round)>=2){j.stage='owner';j.reason='2回実施後も売れ残り。センターピンへ';return s;}
 const saleEligible=restart||e.flowVersion<11||(Object.hasOwn(e,'likesBand')?e.likesBand==='3+':Number.isSafeInteger(e.likes)&&e.likes>=3);
 if(e.flowVersion>=11&&j.platform!=='yahoo_flea')ok(Object.hasOwn(e,'likesBand')?['0-2','3+'].includes(e.likesBand):Number.isSafeInteger(e.likes)&&e.likes>=0,'いいね数を選んでください');
 if(e.flowVersion>=4&&saleEligible&&(j.platform==='mercari'||(e.flowVersion>=17&&j.platform==='rakuma'))){ok(price(c.price),'Shops基準価格が不明です');if(c.price*100>=e.currentPrice*(e.flowVersion>=6?110:e.flowVersion>=5?115:120)){j.stage='sale';j.saleMode='request';j.target=c.price;j.before=e.currentPrice;j.planAt=e.at;j.planVersion=e.flowVersion;return s;}}
 const previousRequest=j.previousSaleMode==='request';j.saleMode='normal';j.planVersion=e.flowVersion||1;
 if(e.flowVersion>=7&&j.platform==='yahoo_flea'){j.stage='price';j.target=(e.flowVersion>=12?Math.floor:Math.ceil)(e.currentPrice*95/10000)*100;}
 else if(!restart&&j.previousKind==='sale'&&saleEligible){ok((e.flowVersion>=4&&previousRequest)||e.currentPrice===j.normalPrice,'復帰価格と現在価格が異なります。保留してください');j.stage='sale';j.target=Math.floor(e.currentPrice*(e.flowVersion>=9?(e.currentPrice>=30000?90:85):90)/10000)*100;}
 else{let sale;if(Object.hasOwn(e,'likesBand')){ok(['0-2','3+'].includes(e.likesBand),'いいね数を選んでください');sale=e.likesBand==='3+';}else{ok(Number.isSafeInteger(e.likes)&&e.likes>=0,'いいね未取得を0件にはできません');sale=e.likes>=3;}j.stage=restart||sale?'sale':'price';j.target=(j.stage==='sale'||e.flowVersion>=12?Math.floor:Math.ceil)(e.currentPrice*(j.stage==='sale'&&e.flowVersion>=9?(e.currentPrice>=30000?95:90):95)/10000)*100;}
 ok(price(j.target)&&j.target<e.currentPrice,'通常ルールで値下げできません。オーナー判断へ');j.before=e.currentPrice;j.planAt=e.at;return s;
}
if(e.op==='execute'){
 if(e.flowVersion>=38&&j.ownerNext){if(done)ok(ownerNextAuthorized(j,file,planTime),'オーナー作業の確認が必要です');else validateOwnerNext(s,j,at,file);}
 if(e.flowVersion>=37&&j.stage==='price'&&j.priceAlignKind){
  const d=done?{kind:j.priceAlignKind,round:Math.max(j.yahooPriceReviewCount||0,j.priceCount||0)+1}:validateAlignment(s,j,at,e.flowVersion);ok(e.confirmed===true&&e.price===j.target,'表示した金額へ変更した後に記録してください');
  j.lastCompleted={id:e.id,kind:'price',adjustment:d.kind,price:e.price,url:e.url||j.url||'',at:e.at};
  j.normalPrice=e.price;j.stage='wait';j.dueAt=stamp(at+(j.platform==='rakuma'?7:5)*DAY);
  if(j.platform==='yahoo_flea'){j.yahooPriceReviewCount=d.round;j.priceCount++;j.round++;}
  j.reason=(d.kind==='rakuma-return'?'下がりすぎた価格を戻しました。':d.kind==='yahoo-trim'?'2回目の端数調整を記録しました。':j.priceAlignManual?.unlisted===true?'Shopsの販売価格へ合わせました。':'メルカリ・Shopsの安い方へ合わせました。')+'次回確認 '+date(Date.parse(j.dueAt));
  delete j.priceAlignKind;delete j.priceAlignBasis;delete j.priceAlignManual;delete j.oldSaleBasis;delete j.ownerPriority;
  return s;
 }
 if(!done&&e.flowVersion>=31&&j.platform==='yahoo_flea'&&j.stage==='list')ok(yahooCapacityPrice(s,j,at)>YAHOO_SKIP_PRICE,'Shopsセール前価格1万円以下は新規出品をスキップしてください');
 ok(!(e.flowVersion>=7&&j.platform==='yahoo_flea'&&j.stage==='sale'),'Yahoo!フリマは再確認してください');ok(['price','sale','list'].includes(j.stage),'実施対象の仕事がありません');if(e.flowVersion>=4&&j.stage==='sale')ok(j.planVersion>= (e.flowVersion>=6?6:e.flowVersion>=5?5:4),'価格差を再確認してください');if(e.flowVersion>=3&&j.stage!=='list')ok((j.staffPick&&!j.staffStarted&&j.stage==='sale'&&j.target===j.staffPick.target)||(e.flowVersion>=38&&ownerNextAuthorized(j,file,planTime))||(j.restartSale&&j.planVersion>=22)||(j.countsKnown&&(j.priceCount<(e.flowVersion>=17&&j.platform==='yahoo_flea'?3:2)||(e.flowVersion>=10&&j.planVersion>=10&&j.stage==='sale'&&j.platform!=='yahoo_flea'))&&j.saleCount<2),'回数上限または回数未確認です。再確認からオーナー判断へ進めてください');const currentCatalog=live(s,j,at);if(!done&&j.stage!=='list'&&j.oldSaleBasis)ok(currentCatalog.price===j.oldSaleBasis,'Shops価格が変わりました。古いセールの確認から計算し直してください');if(!done&&j.stage!=='list'&&j.saleMode==='request')ok(currentCatalog.price===j.target,'Shops価格が変わりました。再確認してください');ok(e.confirmed===true&&e.price===j.target&&date(Date.parse(j.planAt))===date(planTime),'実施価格・確認日が一致しません。再確認してください');
 if(j.stage==='sale'&&j.platform!=='yahoo_flea')ok(e.commentsConfirmed===true,'セール案内投稿を確認してください');
 if(e.flowVersion>=38&&j.ownerNext){ok(ownerNextAuthorized(j,file,planTime),'次の販売方法を選び直してください');delete j.ownerNext;j.saleFinished=false;}delete j.oldSaleBasis;j.lastCompleted={id:e.id,kind:j.stage,price:e.price,url:e.url||j.url||'',at:e.at};
 if(j.stage==='list'){ok((j.platform!=='yahoo_flea'&&!e.url)||urlOK(e.url,j.platform),'新規出品した商品URLを入力してください');if(e.url)j.url=e.url;j.listedAt=e.at;j.round=0;j.saleCount=0;j.priceCount=0;j.legacySaleCount=0;j.countsKnown=true;j.previousKind=null;j.dueAt=stamp(at+(e.flowVersion>=17&&j.platform==='yahoo_flea'?5:10)*DAY);j.stage='wait';return s;}
 if(!j.staffPick)j.round++;if(j.stage==='sale'){
  if(j.staffPick){j.staffStarted=true;j.pinpointKey='staff:'+j.id;}
  if(e.flowVersion===42&&regularSale(j))j.startOnly=true;else delete j.startOnly;
  delete j.rescheduledSale;delete j.rescheduledExpired;delete j.originalEndAt;delete j.lateNoticeDays;if(!j.staffPick){j.saleCount++;j.legacySaleCount++;}j.normalPrice=j.before;j.salePrice=j.target;j.endAt=done?done.endAt:e.flowVersion>=25?date(at+3*DAY)+'T00:00:00+09:00':date(at+2*DAY)+'T22:00:00+09:00';j.announced=false;j.stage='active';}else{if(j.salePolicy==='appeal-v1')j.zeroLikeDropDone=true;j.priceCount++;j.previousKind='price';j.dueAt=stamp(at+5*DAY);j.stage='wait';}return s;
}
if(e.op==='reschedule_sale'){ok(j.stage==='active'&&['mercari','rakuma'].includes(j.platform),'開催中または終了処理前のセールだけ変更できます');const end=Date.parse(e.endAt);ok(e.confirmed===true&&Number.isFinite(end)&&end>at,'未来の終了日時を入力してください');j.rescheduledExpired=at>=Date.parse(j.endAt)||!!(j.rescheduledExpired&&!j.announced);j.endAt=stamp(end);j.announced=false;j.rescheduledSale=true;delete j.originalEndAt;delete j.lateNoticeDays;return s;}
if(done&&e.op==='announce'){j.announced=true;return s;}
if(e.op==='announce'&&j.rescheduledSale){ok(j.stage==='active'&&!j.announced&&at<Date.parse(j.endAt)&&e.confirmed===true,'変更後の期限内にコメント投稿を確認してください');j.announced=true;return s;}
if(e.op==='announce'&&e.flowVersion>=33&&j.pinpointKey&&!j.rescheduledSale){ok(j.stage==='active'&&!j.announced&&date(at)>=pinpointNoticeDate(j)&&at<Date.parse(j.endAt)&&e.confirmed===true,'終了前日の告知日からセール終了までに投稿を確認してください');j.announced=true;return s;}
if(e.op==='announce'&&endDayNotice(j)){ok(j.stage==='active'&&!j.announced&&at<Date.parse(j.endAt)&&date(at)===date(Date.parse(j.endAt)-1)&&e.confirmed===true,'終了当日に販売状態を確認してから投稿してください');j.announced=true;return s;}
if(e.op==='announce'){const scheduled=date(Date.parse(j.originalEndAt||j.endAt)-DAY-1);ok(j.stage==='active'&&j.platform!=='yahoo_flea'&&!j.announced&&(e.flowVersion>=19?date(at)>=scheduled:date(at)===scheduled&&at<Date.parse(j.endAt)),'前日告知の対象日ではありません');ok(e.confirmed===true,'告知の実施確認が必要です');if(e.flowVersion>=19&&date(at)>scheduled){j.originalEndAt=j.originalEndAt||j.endAt;j.endAt=date(at)+'T23:59:59.999+09:00';j.lateNoticeDays=Math.round((Date.parse(date(at))-Date.parse(scheduled))/DAY);}j.announced=true;return s;}
if(e.op==='restore'&&e.flowVersion>=7&&j.platform==='yahoo_flea'){ok(j.stage==='active'&&at>=Date.parse(j.endAt),'終了前です');ok(e.confirmed===true&&e.identityConfirmed===true&&e.saleState==='selling'&&e.price===undefined,'販売状態を確認してください');j.previousKind='price';j.stage='wait';j.dueAt=stamp(at+5*DAY);return s;}
if(e.op==='restore'){delete j.startOnly;if(e.flowVersion>=27&&j.platform!=='yahoo_flea'&&j.saleMode!=='request'){ok(price(j.salePrice)&&e.currentPrice===(done?j.normalPrice:j.salePrice)&&e.conflict===false,'終了前のセール価格一致と商談なしを確認してください');}j.saleFinished=true;delete j.ownerPriority;ok(j.stage==='active'&&at>=Date.parse(j.endAt),'セール終了前です');ok(e.confirmed===true&&e.identityConfirmed===true&&e.saleState==='selling'&&(j.saleMode==='request'?e.flowVersion>=4&&e.price===undefined:e.price===j.normalPrice),'販売状態と元値への復帰を確認してください');if(j.platform!=='yahoo_flea')ok(e.commentsConfirmed===true,'セール関連コメントの削除を確認してください');j.previousSaleMode=j.saleMode||'normal';j.previousKind='sale';j.stage=j.unknownRound?'owner':'wait';if(j.unknownRound)j.reason='既存セールの終了処理済み。回数未確認のため次の値下げはオーナーへ';j.dueAt=stamp(at+7*DAY);if(file.assignee==='OWNER'&&j.staffPick?.batchId){delete j.staffPick;delete j.staffStarted;}return s;}
throw Error('未対応の操作です');}

// Keep reversible status snapshots in replayed state, never rewrite the event log.
function reduce(state,e,file){const s=reduceEvent(state,e,file);updateMarketReference(s,e);if(e.op==='undo_report'){const r=(s.statusRecords||[]).find(r=>r.eventId===e.targetEventId);if(r)r.cancelled=true;}if(['hold','sold','owner_resolve','reincarnating','inspect','capacity_skip','capacity_pause','capacity_delete','listing_price_skip','listing_skip'].includes(e.op)){const before=state.items.filter(k=>{const after=s.items.find(x=>x.id===k.id);return after&&['hold','sold','owner','unlisted','reincarnating'].includes(after.stage)&&JSON.stringify(k)!==JSON.stringify(after);});if(before.length){const ids=new Set(before.map(k=>k.id));(s.statusRecords||=[]).push({eventId:e.id,at:e.at,assignee:file.assignee,op:e.op,saleState:e.saleState||'',before:clone(before),after:clone(s.items.filter(k=>ids.has(k.id))),processed:state.firstProcessed.filter(id=>ids.has(id))});}}return s;}
function statusRecord(s,itemId){return [...(s.statusRecords||[])].reverse().find(r=>!r.cancelled&&r.after.some(k=>k.id===itemId)&&r.after.every(k=>JSON.stringify(s.items.find(x=>x.id===k.id))===JSON.stringify(k)))||null;}
let replayDepth=0,replayCache=new WeakMap();function replay(file,events,writing=false){const outer=replayDepth++===0;if(outer)replayCache=new WeakMap();try{const hit=events&&typeof events==='object'?replayCache.get(file)?.get(events):null;if(hit)return hit;instruction(file);ok(Array.isArray(events)&&events.length<=30000,'操作履歴が不正です');let s=initial(file),last=Date.parse(file.issuedAt);for(let i=0;i<events.length;i++){const e=events[i];ok(e.id===file.receiptId+':'+(i+1)&&Date.parse(e.at)>=last,'操作履歴の順番が不正です');last=Date.parse(e.at);
 if(writing&&i===events.length-1&&e.op==='execute')validateNewExecution(s,e,last,file,events);
 if(writing&&i===events.length-1&&e.op==='announce'&&!e.doneFrom){
  const item=s.items.find(k=>k.id===e.itemId);
  ok(!item?.pinpointKey||item.rescheduledSale,'再告知は不要です。画面を再読み込みしてください。');
 }
 s=reduce(s,e,file);const item=s.items.find(j=>j.id===e.itemId);if(item&&['execute','sold','adopt','restore','announce'].includes(e.op)){delete item.replyPriority;if(['sold','restore'].includes(e.op))delete item.ownerPriority;}if(e.rakumaWait===1)ok(item?.platform==='rakuma'&&item.rakumaSkip&&item.priceAlignMaintain===e.at,'価格維持の記録と判定が一致しません');
if(item&&((item.rakumaSkip&&item.priceAlignMaintain===e.at&&['inspect','old_sale_next'].includes(e.op))||['execute','sold','hold','adopt','pinpoint_start','capacity_skip','capacity_pause','capacity_delete','listing_price_skip','listing_skip'].includes(e.op)||(e.op==='inspect'&&['owner','hold','unlisted'].includes(item.stage)))){if(!s.firstProcessed.includes(item.id))s.firstProcessed.push(item.id);}}let entries=replayCache.get(file);if(!entries){entries=new WeakMap();replayCache.set(file,entries);}entries.set(events,s);return s;}finally{replayDepth--;}}function append(file,events,event,now){return appendWithState(file,events,event,now).events;}
function appendWithState(file,events,event,now){const next=clone(events);next.push({...clone(event),id:file.receiptId+':'+(next.length+1),at:stamp(now)});const state=replay(file,next,true);
 // The pre-cutover reader strictly checks event keys. Only a new, actual skip
 // needs this guard, so a stale client cannot turn it into a price instruction.
 if(event.flowVersion===41&&['inspect','old_sale_next'].includes(event.op)){
  const last=next[next.length-1],j=state.items.find(k=>k.id===last.itemId);
  if(j?.rakumaSkip&&j.priceAlignMaintain===last.at)last.rakumaWait=1;
 }
 return {events:next,state};}
function csvEvent(file,text,name,modified,hash,items=initial(file).items){const parsed=C.csv(C.empty(),text,name,Date.now()),ids=new Set(items.map(j=>j.productId));return {op:'csv',flowVersion:37,fileName:name,fileModifiedAt:stamp(modified),sha256:hash,latestConfirmed:true,catalog:I.annotate(B.catalog(parsed.catalog.map(c=>({...c,displayPrice:c.price})),Date.now()),text).map(c=>({code:c.code,shopItemId:c.shopItemId,title:c.title,price:c.price,displayPrice:c.displayPrice,stock:c.stock,brand:c.brand||'',hashtags:c.hashtags||[],descriptionCodes:c.descriptionCodes||[]}))};}
function result(file,events,now){replay(file,events);ok(!events.length||Date.parse(events.at(-1).at)<=now,'書出日時が不正です');return {format:'ry-normal-v1',type:'result',receiptId:file.receiptId,code:file.code,assignee:file.assignee,issuedAt:file.issuedAt,exportedAt:stamp(now),events:clone(events)};}
function receive(file,previous,out,name){keys(out,['format','type','receiptId','code','assignee','issuedAt','exportedAt','events']);ok(out.format==='ry-normal-v1'&&out.type==='result'&&filenameMatches(out,name),'結果ファイル名・形式が不一致です');for(const k of ['receiptId','code','assignee','issuedAt'])ok(out[k]===file[k],'受付番号・担当・指示が一致しません');ok(Array.isArray(out.events)&&Number.isFinite(Date.parse(out.exportedAt))&&(!out.events.length||Date.parse(out.events.at(-1).at)<=Date.parse(out.exportedAt)),'結果日時が不正です');const state=replay(file,out.events);const prior=previous||[];ok(prior.length<=out.events.length&&prior.every((e,i)=>JSON.stringify(e)===JSON.stringify(out.events[i])),'受領済み結果の巻戻し・競合です');return {events:clone(out.events),duplicate:prior.length===out.events.length,state};}
function soldSource(s,j){return j.stage==='sold'?j:j.stage==='hold'&&j.reason==='この商品の売却報告あり。別販路は要確認'?s.items.find(k=>k.productId===j.productId&&k.stage==='sold')||null:null;}
function isStockEmpty(j){return j.stage==='hold'&&j.reason==='Shops在庫なし';}
function saleThreshold(c){const tags=Array.isArray(c?.hashtags)?c.hashtags:[];return tags.some(t=>String(t).normalize('NFKC').toLowerCase()==='#yukiアクセサリー')?2:3;}
function saleLikes(e,c){const threshold=saleThreshold(c),low=threshold===2?'0-1':'0-2',high=threshold+'+';const n=Object.hasOwn(e,'likesBand')?(e.likesBand===low?0:e.likesBand===high?threshold:null):e.likes;ok(Number.isSafeInteger(n)&&n>=0,'いいね数を選んでください');return n;}
function pinpointNoticeDate(j){return date(Date.parse(j.endAt)-DAY-1);}
function endDayNotice(j){return j.salePolicy==='appeal-v1'||(j.salePolicy==='percent-accessory-v1'&&j.platform==='mercari');}
// Completed sale work stays in history until the existing seven-day review date.
// This is a view of recorded events, not a rewrite of historical states or counts.
function postSaleReview(j){return !!j&&j.stage==='owner'&&j.saleFinished===true&&j.unknownRound&&j.previousKind==='sale'&&j.reason==='既存セールの終了処理済み。回数未確認のため次の値下げはオーナーへ';}
function saleClosed(j,now){return !!j&&!pinpointChoice(j,now)&&!j.rakumaSkip&&!j.lastCompleted?.adjustment&&j.saleFinished===true&&j.previousKind==='sale'&&(j.stage==='wait'||postSaleReview(j))&&now<Date.parse(j.dueAt);}
function activeTask(j,now,policy){
 const end=Date.parse(j.endAt);
 if(now>=end)return 'restore';
 if(j.announced)return 'wait';
 if(j.rescheduledSale)return 'announce';
 // Pinpoint sales, including open ones, wait until expiry. An explicit date change above still needs a replacement.
 if(j.pinpointKey)return 'wait';
 if(startOnly(j,now))return 'wait';
 if(endDayNotice(j))return date(now)===date(end-1)?'announce':'wait';
 if(j.platform==='yahoo_flea')return 'wait';
 const day=date(now);
 return (policy>=19&&day>=date(Date.parse(j.originalEndAt||j.endAt)-DAY-1))||day===date(end-DAY-1)?'announce':'wait';
}
function due(s,now){return staffDue(s,baseDue(s,now),now);}
function baseDue(s,now){return s.items.map(j=>({...j,task:soldSource(s,j)?j.stage==='sold'?'sold':'sold_elsewhere':pinpointChoice(j,now)?'pinpoint_choice':saleClosed(j,now)?'sale_closed':ownerNextTask(j,now)?ownerNextTask(j,now):alignmentDue(j,now)?alignmentDue(j,now):['rakuma','yahoo_flea'].includes(j.platform)&&['price','sale'].includes(j.stage)&&j.planVersion<37?'inspect':['mercari','rakuma'].includes(j.platform)&&['sale','price'].includes(j.stage)&&!(j.planVersion>=28)?'inspect':isStockEmpty(j)?'stock_empty':s.policyVersion>=17&&['price','sale','list'].includes(j.stage)&&!(j.planVersion>=17)?'inspect':j.platform==='yahoo_flea'&&j.stage==='sale'?'inspect':j.stage==='sale'&&!(j.planVersion>=6)?'inspect':['price','sale'].includes(j.stage)&&!(j.restartSale&&j.planVersion>=22)&&(!j.countsKnown||(j.priceCount>=(j.planVersion>=17&&j.platform==='yahoo_flea'?3:2)&&!(j.planVersion>=10&&j.stage==='sale'&&j.platform!=='yahoo_flea'))||j.saleCount>=2)?'inspect':['price','sale','list'].includes(j.stage)&&date(Date.parse(j.planAt))!==date(now)?'inspect':j.stage==='active'?activeTask(j,now,s.policyVersion):j.stage==='wait'?(now>=Date.parse(j.dueAt)?'inspect':'wait'):j.stage})).sort((a,b)=>(Number(!!b.replyPriority)-Number(!!a.replyPriority))||(Number(!!b.ownerPriority)-Number(!!a.ownerPriority))||(Number(b.historyRef==='owner-manual-shops'&&!s.firstProcessed.includes(b.id)&&['inspect','price','sale','list'].includes(b.task))-Number(a.historyRef==='owner-manual-shops'&&!s.firstProcessed.includes(a.id)&&['inspect','price','sale','list'].includes(a.task)))||({restore:0,announce:1,price:2,sale:2,list:2,inspect:3}[a.task]??9)-({restore:0,announce:1,price:2,sale:2,list:2,inspect:3}[b.task]??9));}
function progress(s){const completed=s.items.filter(j=>isStockEmpty(j)||['sold','owner','unlisted','reincarnating'].includes(j.stage)||(j.stage==='wait'&&j.previousKind==='sale'&&j.countsKnown&&j.saleCount>=2&&j.platform!=='yahoo_flea')).length;const excluded=s.items.filter(j=>j.stage!=='sold'&&soldSource(s,j)).length;const held=s.items.filter(j=>j.stage==='hold'&&!isStockEmpty(j)&&!soldSource(s,j)).length;return {total:s.items.length,completed,held,excluded,remaining:s.items.length-completed-excluded,reached150:completed>=150};}
function persist(storage,key,x){instruction(x.file);replay(x.file,x.events);const raw=JSON.stringify(x);storage.setItem(key,raw);ok(storage.getItem(key)===raw,'端末保存の読み戻し不一致');return clone(x);}
const summaryCache=new Map();
function periodSummary(file,events,now,monthly=false){
 const signature=JSON.stringify([file,events]);let days=summaryCache.get(signature);
 const empty=()=>({price:0,sale:0,list:0,announce:0,restore:0});
 if(!days){
  replay(file,events);days={};const seen=new Set();
  function visit(file,events){
   if(file.carry)visit(file.carry.file,file.carry.events);
   let state=initial(file);
   for(const e of events){
    const before=state.items.find(j=>j.id===e.itemId),stage=before?.stage;
    state=reduce(state,e,file);
    const key=file.receiptId+'|'+e.id;ok(!seen.has(key),'集計対象の受付・操作履歴が重複しています');seen.add(key);
    const day=date(Date.parse(e.at)),out=days[day]||=(empty());
    if(e.op==='execute'&&stage==='wait'&&before?.rakumaSkip?.legacy&&state.items.find(k=>k.id===e.itemId)?.lastCompleted?.id===e.id)out.price++;
    else if(e.op==='execute'&&['price','sale','list'].includes(stage)){if(stage==='sale'){out.price++;if(before.platform!=='yahoo_flea')out.sale++;}else out[stage]++;}
    if(e.op==='announce')out.announce++;
    if(e.op==='restore'){out.restore++;if(before.platform!=='yahoo_flea'&&before.saleMode!=='request')out.price++;}
   }
  }
  visit(file,events);if(summaryCache.size>=8)summaryCache.delete(summaryCache.keys().next().value);summaryCache.set(signature,days);
 }
 const target=date(now),out=empty();
 for(const [day,counts]of Object.entries(days))if(monthly?day.slice(0,7)===target.slice(0,7):day===target)for(const k of Object.keys(out))out[k]+=counts[k];
 return out;
}
function dailySummary(file,events,now){return periodSummary(file,events,now);}
function monthlySummary(file,events,now){return periodSummary(file,events,now,true);}
function listingLinks(file,events){const state=replay(file,events),patterns={mercari:/^\/item\/(m\d+)\/?$/,rakuma:/^\/([a-f0-9]{32})\/?$/,yahoo_flea:/^\/item\/([a-zA-Z0-9]+)\/?$/};return state.items.flatMap(j=>{if(!j.url||!urlOK(j.url,j.platform))return [];const u=new URL(j.url),m=u.pathname.match(patterns[j.platform]);if(!m||u.username||u.password)return [];return [{shopProductId:j.productId,managementNo:j.code,platform:j.platform,listingId:m[1],url:u.origin+u.pathname.replace(/\/$/,''),itemId:j.id}];});}
function listingMetadata(state,item){const c=state.csv?.catalog?.find(c=>c.shopItemId===item.productId&&c.code===item.code);return {brand:c?.brand?.trim()||'VINTAGE',hashtags:c?.hashtags?.length?c.hashtags.join(' '):'#yukiアクセサリー'};}
function captureEvent(j,v,now){
 ok(v&&v.format==='ry132-capture-v1'&&v.platform===j.platform,'取得データの販路が違います');
 ok(v.code===j.code||(v.photoConfirmed===true&&v.expectedCode===j.code),'取得データの商品が違います');
 const patterns={mercari:/^\/item\/(m\d+)\/?$/,rakuma:/^\/([a-f0-9]{32})\/?$/,yahoo_flea:/^\/item\/([a-zA-Z0-9]+)\/?$/};
 ok(urlOK(v.url,j.platform),'取得URLが違います');const u=new URL(v.url),m=u.pathname.match(patterns[j.platform]);
 ok(m&&!u.username&&!u.password&&(!v.listingId||v.listingId===m[1]),'取得商品IDが違います');
 ok(price(v.price)&&Number.isSafeInteger(v.likes)&&v.likes>=0,'取得価格・いいね数が不正です');
 ok(['selling','sale','old_sale','relisting','sold','reincarnating','missing','shops_empty','unknown'].includes(v.state),'取得状態が不正です');
 const captured=Date.parse(v.capturedAt);ok(Number.isFinite(captured)&&captured<=now+300000,'取得日時が不正です');
 const listed=v.listedAt==null?null:Date.parse(v.listedAt);ok(listed===null||(Number.isFinite(listed)&&listed<=captured),'出品日時が不正です');
 return {op:'capture',itemId:j.id,capture:{format:'ry132-capture-v1',platform:j.platform,code:v.code,expectedCode:j.code,photoConfirmed:v.photoConfirmed===true,url:u.origin+u.pathname.replace(/\/$/,''),listingId:m[1],price:v.price,likes:v.likes,state:v.state,capturedAt:stamp(captured),listedAt:listed===null?null:stamp(listed)}};
}
const api={appendWithState,nextStaffTime,pickThrough,pinpointChoice,pinpointLimit,soldChannels,currentPlan,revisePlan,sharedMercari,startWork,checkWork,planInput,checkRakumaPlan,release:"20270102-pin-start-only",workEvent,quietWait,manualMercariItem,validateOwnerNext,ownerChoiceAvailable,ownerChoiceProposal,ownerNextTask,crossPriceBasis,crossPriceDecision,validateAlignment,saleClosed,postSaleReview,soldSource,identityPageURL:I.pageURL,identityIssue:I.issue,identityIssues:I.issues,identityPageEvidence:I.evidence,identityEvidenceText:I.evidenceText,identityDecision:I.decision,identityValidateDecision:I.validateDecision,identityCorrection,stockChecks,YAHOO_PRIORITY_PRICE,YAHOO_SKIP_PRICE,yahooCapacityPrice,yahooCapacityCandidates,saleThreshold,activeTask,pinpointNoticeDate,endDayNotice,captureEvent,listingMetadata,listingLinks,statusRecord,monthlySummary,dailySummary,instruction,filename,filenameMatches,initial,replay,append,csvEvent,result,receive,due,progress,persist,date,urlOK};if(typeof module!=='undefined')module.exports=api;else root.NormalSales=api;
})(typeof globalThis!=='undefined'?globalThis:this);