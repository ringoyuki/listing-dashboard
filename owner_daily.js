/* Owner-only suggestions. Candidate input is private local data, never a public feed. */
(function(root){'use strict';
const DAY=86400000,FORMAT='ry-daily-candidates-v1',KEY='ry_owner_daily_candidates_v1';
const clone=x=>JSON.parse(JSON.stringify(x)),day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
const price=n=>Number.isSafeInteger(n)&&n>=300&&n<=9999999;
function ok(x,m){if(!x)throw Error(m);}
function itemId(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='jp.mercari.com'&&/^\/item\/m\d+$/.test(u.pathname)?u.pathname.slice(6):null;}catch{return null;}}
function validate(feed,now=Date.now()){
 ok(feed?.format===FORMAT&&/^\d{4}-\d{2}-\d{2}$/.test(feed.date)&&feed.date<=day(now),'候補の日付・形式を確認してください');
 ok(typeof feed.sourceUrl==='string'&&/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+\//.test(feed.sourceUrl),'候補シートのURLが必要です');
 ok(Array.isArray(feed.items)&&feed.items.length<=3,'候補は1日3件までです');
 const ids=new Set(),codes=new Set();
 for(const c of feed.items){const id=itemId(c.url);
  ok(id&&id===c.listingId&&!ids.has(id)&&!codes.has(c.code),'商品URLの不一致・重複があります');ids.add(id);codes.add(c.code);
  ok(/^[A-E]\d+(?:_\d+)*$/.test(c.code)&&/^[A-Za-z0-9]+$/.test(c.shopProductId),'商品番号を確認してください');
  ok(typeof c.title==='string'&&c.title.length>0&&c.title.length<500,'商品名を確認してください');
  ok(price(c.currentPrice)&&Number.isSafeInteger(c.likes)&&c.likes>=0,'個人メルカリの現在価格・いいねを確認してください');
  ok(['available','sold','unknown'].includes(c.status)&&Number.isFinite(Date.parse(c.checkedAt))&&Date.parse(c.checkedAt)<=now+300000,'販売状態・確認日時を確認してください');
  ok(c.identityVerified===true,'管理番号と商品ページの照合が必要です');
  ok(c.referencePrice==null||price(c.referencePrice),'参考価格を確認してください');
  ok(typeof c.hook==='string'&&c.hook.length<=160&&typeof c.reason==='string'&&c.reason.length<=1000,'見どころ・選定理由を確認してください');
 }
 return clone(feed);
}
function empty(){return {format:FORMAT,batches:[],drafts:{}};}
function merge(old,feed,now=Date.now()){
 const f=validate(feed,now),s=clone(old||empty());ok(s.format===FORMAT&&Array.isArray(s.batches)&&s.drafts&&typeof s.drafts==='object','保存済み候補の形式が違います');
 if(!f.items.length)return s;
 const prior=s.batches.find(b=>b.date===f.date);
 if(prior){ok(JSON.stringify(prior.feed)===JSON.stringify(f),'同じ日の候補が変更されています。既存候補は上書きしません');return s;}
 const seen=new Set(s.batches.flatMap(b=>b.feed.items.map(c=>c.listingId)));
 s.batches.push({date:f.date,feed:f,importedAt:new Date(now).toISOString(),visibleIds:f.items.filter(c=>!seen.has(c.listingId)).map(c=>c.listingId)});
 return s;
}
function queue(s){return s.batches.flatMap(b=>b.visibleIds.map(id=>{const key=b.date+':'+id;return {key,date:b.date,source:b.feed.sourceUrl,c:{...b.feed.items.find(c=>c.listingId===id),...(s.confirmations?.[key]||{})},completed:s.completed?.[key]||null};})).sort((a,b)=>a.date.localeCompare(b.date));}
function markDone(s,key,done,now=Date.now()){ok(queue(s).some(r=>r.key===key),'候補が見つかりません');const next=clone(s);next.completed={...next.completed};if(done)next.completed[key]={at:new Date(now).toISOString()};else delete next.completed[key];return next;}
function reconfirm(s,key,currentPrice,likes,now=Date.now(),priorSaleClosed=false){ok(price(currentPrice)&&Number.isSafeInteger(likes)&&likes>=0,'現在価格・いいね数を確認してください');const r=queue(s).find(r=>r.key===key);ok(r&&!r.completed,'未実施の候補を選んでください');const next=clone(s);next.confirmations={...next.confirmations,[key]:{currentPrice,likes,status:'available',checkedAt:new Date(now).toISOString(),...(priorSaleClosed?{priorSaleClosed:true}:{})}};const d=next.drafts[key];if(d&&(d.basePrice!==currentPrice||deadline(d.endDate)<=now))delete next.drafts[key];return next;}
function finish(s,key,d,now=Date.now()){const r=queue(s).find(r=>r.key===key);ok(r&&!r.completed,'未実施の候補を選んでください');validateDraft(r.c,d,now);const next=markDone(s,key,true,now);next.drafts[key]={...d,basePrice:r.c.currentPrice};next.completed[key]={...next.completed[key],price:d.price,endDate:d.endDate,basePrice:r.c.currentPrice,code:r.c.code,url:r.c.url,round:d.round||0};return next;}
function history(c,context,now=Date.now()){
 const matches=(context?.records||[]).flatMap(r=>r.items.filter(j=>j.platform==='mercari'&&(j.code===c.code||j.productId===c.shopProductId||itemId(j.url)===c.listingId)).map(j=>({role:r.role,j})));
 if(matches.some(m=>m.j.staffPick?.batchId))return {blocked:'追加JSONで担当済みです。二重に開始しないでください。'};
 const owned=context?.ownerProductIds?.includes(c.shopProductId),others=matches.filter(m=>m.role!=='OWNER');
 if(!matches.length&&owned&&c.priorSale)others.push({role:c.priorSale.sourceRole,j:{...c.priorSale,platform:'mercari'}});
 if(others.length&&!owned)return {blocked:others[0].role+'さんの担当です。オーナー担当への反映を待っています',other:true};
 const own=matches.filter(m=>m.role==='OWNER');if(own.length>1)return {blocked:'同一商品の履歴が複数あります。通常作業で確認してください'};
 if(!own.length&&others.length>1)return {blocked:'担当履歴が複数あります。重ねてセールを開始しません'};
 const j=own[0]?.j||others[0]?.j;
 if(j&&(j.code!==c.code||j.productId!==c.shopProductId||(j.url&&itemId(j.url)!==c.listingId)))return {blocked:'登録情報と商品URL・管理番号が一致しません'};
 if(!own.length&&j?.stage==='active'&&Number.isFinite(Date.parse(j.endAt))&&Date.parse(j.endAt)<=now){
  const priorCleared=c.priorSaleClosed===true&&c.currentPrice===j.normalPrice;
  return {j,fromStaff:true,priorSaleCheck:true,...(!priorCleared?{blocked:'前回セールの終了記録が未反映です。商品ページで元値への復帰・古いセールコメント削除・商談なしを確認してください'}:{})};
 }
 if(j&&['active','sold','hold','owner','unlisted','reincarnating'].includes(j.stage))return {blocked:j.stage==='active'?'既存セールの価格・期限を維持します。通常作業を開いてください':'通常作業の確認待ち・処理済みです',j,fromStaff:!own.length&&!!others.length};
 return {j,fromStaff:!own.length&&!!others.length};
}
function proposal(c,context,now=Date.now()){
 if(context?.coordinationRequired&&(!context.coordinationReady||!context.ownerProductIds?.includes(c.shopProductId)))return {blocked:'スタッフ側の作業停止を確認中です。候補は保存されています'};
 const h=history(c,context,now);if(h.blocked)return h;
 if(day(Date.parse(c.checkedAt))!==day(now))return {...h,blocked:'前日以前の確認です。下の欄で現在価格・いいね・販売中であることを確認してください'};
 const cat=context?.catalog?.filter(x=>x.code===c.code&&x.shopItemId===c.shopProductId)||[];
 if(cat.length!==1)return {...h,blocked:'最新Shops CSVで同一商品を確認してください'};
 if(!(cat[0].stock>0))return {...h,blocked:'Shops在庫0・不明です。他販路を確認してください'};
 if(context.csvDay!==day(now))return {...h,blocked:'本日のShops CSVを読み込んでください'};
 if(c.status!=='available')return {...h,blocked:c.status==='sold'?'売却済みです':'販売状態を確認できません'};
 const threshold=(cat[0].hashtags||[]).some(t=>String(t).normalize('NFKC').toLowerCase()==='#yukiアクセサリー')?2:3;
 if(c.likes<threshold)return {...h,blocked:'いいね'+threshold+'件未満です。通常作業で確認してください'};
 if(h.j?.countsKnown&&h.j.saleCount>=2)return {...h,blocked:'セール2回実施済みです。次の施策を確認してください'};
 const known=!!h.j?.countsKnown,round=known?h.j.saleCount+1:null;
 const rate=round===2?(c.currentPrice<30000?15:10):(c.currentPrice<30000?10:5);
 const amount=Math.floor(c.currentPrice*(100-rate)/10000)*100;
 if(!price(amount)||amount>=c.currentPrice)return {...h,blocked:'値下げ可能な価格を確認してください'};
 return {...h,amount,round,known,note:known?'通常ルールの第'+round+'回セール案':'初回セールの場合の案（過去の実施回数は未確認）',endDate:day(now+2*DAY)};
}
function adoptExisting(s,key,j,now=Date.now()){
 const r=queue(s).find(r=>r.key===key);ok(r&&!r.completed&&j?.stage==='active','引継ぎできる開催中のセールがありません');
 ok(j.code===r.c.code&&j.productId===r.c.shopProductId&&itemId(j.url)===r.c.listingId,'引継ぐ商品の情報が一致しません');
 const start=j.lastCompleted?.at,end=Date.parse(j.endAt);
 ok(j.lastCompleted?.kind==='sale'&&Number.isFinite(Date.parse(start))&&Date.parse(start)<=now&&end>now&&price(j.normalPrice)&&price(j.salePrice)&&j.salePrice<j.normalPrice,'開催中セールの価格・期限・開始記録を確認してください');
 const endDate=day(end-1),next=clone(s),round=j.countsKnown?j.saleCount:0;ok([0,1,2].includes(round),'セール回数を確認してください');
 next.completed={...next.completed,[key]:{at:start,price:j.salePrice,endDate,basePrice:j.normalPrice,code:r.c.code,url:r.c.url,round,adopted:true,sourceEventId:j.lastCompleted.id}};
 next.drafts={...next.drafts,[key]:{price:j.salePrice,endDate,basePrice:j.normalPrice,round}};return next;
}
function deadline(date){ok(/^\d{4}-\d{2}-\d{2}$/.test(date),'終了日を確認してください');const n=Date.parse(date+'T00:00:00+09:00')+DAY;ok(day(n-DAY)===date,'終了日が不正です');return n;}
function validateDraft(c,d,now=Date.now()){ok(price(d.price)&&d.price<c.currentPrice,'現在価格より低い販売価格を入力してください');ok(deadline(d.endDate)>now,'終了日が過ぎています');return d;}
function comment(c,d,now=Date.now()){
 validateDraft(c,d,now);const today=day(now),fmt=n=>n.toLocaleString('ja-JP'),dt=d.endDate.split('-');
 const head=today>='2026-11-26'&&today<'2026-12-16'?'♠️超メルカリ市 開催記念セール♠️':today>='2026-12-16'&&today<'2026-12-26'?'🎄年末・クリスマスセール🎄':today>='2026-12-26'&&today<'2027-01-01'?'♠️年越しセール♠️':today>='2027-01-01'&&today<'2027-01-08'?'🎍新春セール🎍':'♠️期間限定セール♠️';
 return [head,'♦️先着1名様・'+Number(dt[1])+'/'+Number(dt[2])+' 24時まで♦️','','✨'+fmt(c.currentPrice)+'円 →【'+fmt(d.price)+'円】✨','値下げしました❗️','',...(c.hook?[c.hook,'']:[]),'✅コメントなし・即購入大歓迎','✅一点もの・再入荷なし','✅終了後は'+fmt(c.currentPrice)+'円に戻します','','気になっていた方はこの機会に✨','そのまま購入手続きへどうぞ❗️','','※追加のお値下げはご遠慮ください'].join('\n');
}
const api={FORMAT,KEY,day,empty,validate,merge,queue,markDone,reconfirm,finish,adoptExisting,itemId,history,proposal,deadline,validateDraft,comment};if(typeof module!=='undefined')module.exports=api;else root.OwnerDaily=api;
})(globalThis);
