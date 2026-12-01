(function(root){'use strict';
const clone=x=>JSON.parse(JSON.stringify(x)),ensure=(v,m)=>{if(!v)throw Error(m);};
const id=j=>({productId:j.productId??j.shopItemId,code:j.code,title:j.title});
const same=(a,b)=>!!a&&!!b&&a.productId===b.productId&&a.code===b.code&&a.title===b.title;
const indexCache=new WeakMap();
function index(catalog){if(indexCache.has(catalog))return indexCache.get(catalog);const byId=new Map(),byCode=new Map();for(const c of catalog){for(const [map,key]of [[byId,c.shopItemId],[byCode,c.code]]){if(!map.has(key))map.set(key,[]);map.get(key).push(c);}}const out={byId,byCode};indexCache.set(catalog,out);return out;}
function annotate(catalog,text){const P=typeof module!=='undefined'?require('./shops_csv_core.js'):root.ShopsCsvReview;const rows=P.parse(text,'product').rows;return catalog.map((c,i)=>{const desc=String(rows[i]['商品説明']||''),at=desc.lastIndexOf('管理番号'),part=at<0?'':desc.slice(at,at+200);return {...c,descriptionCodes:[...new Set(part.match(/\b[A-E]\d+(?:_\d+)*\b/g)||[])]};});}
function issue(s,j){
 if(!j||!s.csv||j.identityRetired)return null;
 const {byId,byCode}=index(s.csv.catalog),rows=byId.get(j.productId)||[],codes=byCode.get(j.code)||[];
 let reason='';
 if(rows.length>1||codes.length>1)reason='CSVに商品ID・管理番号の重複があります';
 else if(!rows.length)reason='最新CSVに元の商品IDがありません';
 else if(rows[0].code!==j.code)reason='管理番号が変わっています';
 else if(rows[0].title!==j.title)reason='商品名が変わっています';
 else if(rows[0].descriptionCodes?.some(c=>c!==rows[0].code))reason='CSVの商品管理コードと説明文の管理番号が一致しません';
 if(!reason)return null;
 const candidates=[...new Set([...rows,...codes])].map(c=>({...id(c),descriptionCodes:c.descriptionCodes||[]}));
 return {source:id(j),reason,candidates,basis:JSON.stringify(candidates)};
}
function issues(s){return s.items.filter(j=>!['sold','unlisted','reincarnating','identity_retired'].includes(j.stage)).map(j=>({itemId:j.id,...issue(s,j)})).filter(x=>x.source);}
function pageURL(url,platform){try{const u=new URL(url),h={mercari:'jp.mercari.com',rakuma:'item.fril.jp',yahoo_flea:'paypayfleamarket.yahoo.co.jp'},p={mercari:/^\/item\/m\d+\/?$/,rakuma:/^\/[a-f0-9]{32}\/?$/,yahoo_flea:/^\/item\/[a-zA-Z0-9]+\/?$/};return u.protocol==='https:'&&u.hostname===h[platform]&&!u.username&&!u.password&&p[platform].test(u.pathname);}catch{return false;}}
function evidence(v,j){
 ensure(v&&['page','missing'].includes(v.status),'問題が起きた商品ページURLを入力してください。ページが見つからない場合は検索確認を選んでください');
 if(v.status==='page')ensure(pageURL(v.url,j.platform),'この販路の商品ページURLを入力してください（Shops・検索画面・別販路のURLは使えません）');
 else ensure(v.searched===true&&typeof v.reason==='string'&&v.reason.trim().length>0&&v.reason.length<=300,'商品ページが見つからない理由と検索確認が必要です');
 return clone(v);
}
function searchURL(j){return ({mercari:'https://jp.mercari.com/search?keyword=',rakuma:'https://fril.jp/s?query=',yahoo_flea:'https://paypayfleamarket.yahoo.co.jp/search/'}[j.platform])+encodeURIComponent(j.code);}
function evidenceText(v,j){return v.status==='page'?'問題が起きた商品ページURL：'+v.url:'商品ページ：検索しても見つかりませんでした\n確認結果：'+v.reason+'\n確認した検索先：'+searchURL(j);}
function decision(s,j,choice,target,assignee,now){
 const x=issue(s,j);ensure(x,'商品情報の不一致がありません');
 const d={format:'ry-identity-decision-v1',decisionId:'identity-'+now+'-'+j.id,assignee,source:x.source,basis:x.basis,choice,target:choice==='same'?target:null,confirmed:true,confirmedAt:new Date(now).toISOString()};
 validateDecision(s,d,assignee);return d;
}
function validateDecision(s,d,assignee){
 ensure(d&&d.format==='ry-identity-decision-v1'&&typeof d.decisionId==='string'&&d.decisionId.length<200&&d.assignee===assignee&&d.confirmed===true&&Number.isFinite(Date.parse(d.confirmedAt))&&['same','different'].includes(d.choice),'オーナー確認JSONの担当・形式を確認してください');
 const jobs=s.items.filter(j=>same(id(j),d.source)&&!j.identityRetired);
 ensure(jobs.length,'この訂正は現在の商品の情報と一致しません');
 const x=issue(s,jobs[0]);ensure(x&&x.basis===d.basis,'CSVの商品情報が変わっています。最新CSVでオーナーが再確認してください');
 if(d.choice==='same'){
  const rows=s.csv.catalog.filter(c=>same(id(c),d.target));
  ensure(rows.length===1&&/^[A-E]\d+(?:_\d+)*$/.test(d.target.code),'訂正先は最新CSVの一意な商品を選んでください');
  ensure(!rows[0].descriptionCodes?.some(c=>c!==rows[0].code),'先にShopsの商品管理コードと説明文の番号を確認・訂正し、最新CSVを読み込んでください');
  const ix=index(s.csv.catalog);ensure(ix.byId.get(d.target.productId)?.length===1&&ix.byCode.get(d.target.code)?.length===1,'訂正先のID・管理番号が重複しています');
  ensure(!s.items.some(j=>!jobs.some(k=>k.id===j.id)&&!j.identityRetired&&(j.productId===d.target.productId||j.code===d.target.code)),'訂正先は別の作業に割当済みです。重複を解消してから確認してください');
 }
 return jobs;
}
function apply(s,d,assignee,at){
 const jobs=validateDecision(s,d,assignee),ids=new Set(jobs.map(j=>j.id));
 const fix=j=>{if(!j||!ids.has(j.id))return;if(d.choice==='same'){Object.assign(j,d.target);j.identityCorrection={fromCode:d.source.code,fromTitle:d.source.title,at,decisionId:d.decisionId};if(j.replyResume)fix(j.replyResume);}else{j.identityRetired=true;j.stage='identity_retired';j.reason='オーナー確認：別商品。旧商品の作業を停止しました。';}j.identityDecisionId=d.decisionId;};
 s.items.forEach(fix);
 if(d.choice==='same'){for(const r of s.statusRecords||[]){r.before.forEach(fix);r.after.forEach(fix);}s.reportUndo?.items.forEach(fix);}
 for(const j of jobs)if(s.observations)delete s.observations[j.id];
 return s;
}
const api={annotate,issue,issues,pageURL,evidence,evidenceText,searchURL,decision,validateDecision,apply};
if(typeof module!=='undefined')module.exports=api;else root.WorkIdentity=api;
})(typeof globalThis!=='undefined'?globalThis:this);