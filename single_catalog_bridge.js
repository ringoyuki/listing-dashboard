(function(root){'use strict';
const fields=['code','shopItemId','title','price','stock','status','shopsRegDate','shopsUpdatedAt','category','actualSymbol','likes','views',
  'brandId','shippingMethod','shippingOrigin','shippingDays'];
function project(old,state){
  if(!state.source)return old;
  const keyOf = item => item.shopItemId+'|'+item.code;
  const previous=new Map(),seen=new Set(),out=[];
  for(const item of old){
    const key=keyOf(item);
    previous.set(key,previous.has(key)?null:item);
  }
  for(const c of state.catalog){
    const key=keyOf(c);
    if(seen.has(key))throw Error('CSVに重複する商品があります');
    seen.add(key);
    const prior=previous.get(key);
    const x=prior?{...prior,urls:{...prior.urls}}:{id:'shops:'+c.shopItemId+':'+c.code,memo:'',urls:{}};
    // CSVにある列は空欄も反映する。作業用の簡易データにない列は既存値を保つ。
    for(const f of fields)if(Object.hasOwn(c,f))x[f]=c[f];
    x.code=c.code||'CHECK';
    x.urls.mercari_shops='https://jp.mercari.com/shops/product/'+encodeURIComponent(c.shopItemId);
    if(c.shopItemId==="2JVvREZ9Fz7X3tNUBSKaS4"&&c.code==="D196_841"&&c.title==="掌の小宇宙 USヴィンテージ 1960年代 スターリングシルバー アートガラスリング 幻想ブルー 約14.5号")x.urls.rakuma="https://item.fril.jp/43c58d524aab09e051b005b83bc71672";
    x.csvAbsent=false;
    out.push(x);
  }
  for(const x of old)if(!seen.has(keyOf(x)))out.push({...x,csvAbsent:true});
  return out;
}
function sync(storage,state){const oldRaw=storage.getItem('listing_mgr_v5')||'[]',old=JSON.parse(oldRaw);if(!Array.isArray(old))throw Error('商品検索の保存データが不正です');const items=project(old,state),raw=JSON.stringify(items);storage.setItem('listing_mgr_v5',raw);if(storage.getItem('listing_mgr_v5')!==raw)throw Error('商品検索データの読み戻し不一致');storage.setItem('csv_filename',state.source.fileName);storage.setItem('csv_updated_at','Drive作成 '+(state.source.createdTime||'未確認')+' ／ 更新 '+(state.source.modifiedTime||'未確認')+' ／ 取得 '+state.source.importedAt);return items;}
if(typeof module!=='undefined')module.exports={project,sync};else root.SingleCatalog={project,sync};
})(typeof globalThis!=='undefined'?globalThis:this);