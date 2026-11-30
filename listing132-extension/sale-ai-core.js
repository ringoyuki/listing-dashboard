(function(root){'use strict';
const PROTOCOL='ry132-sale-ai-v1';
function assert(v,m){if(!v)throw Error(m);}
function normalize(s){return String(s||'').replace(/\r\n?/g,'\n').trim();}
function listingId(url){return /^https:\/\/jp\.mercari\.com\/item\/(m\d+)\/?$/.exec(url||'')?.[1]||null;}
function deadline(end){const t=Date.parse(end);assert(Number.isFinite(t),'期限未確認');const midnight=new Date(t+32400000).toISOString().slice(11,19)==='00:00:00';const d=new Date(t+32400000-(midnight?1:0));return(d.getUTCMonth()+1)+'/'+d.getUTCDate()+' '+(midnight?'24':d.getUTCHours())+'時';}
function validate(c,now=Date.now()){
 assert(c?.protocol===PROTOCOL&&c.platform==='mercari','対象外');assert(['A','B','OWNER'].includes(c.role),'担当未確認');
 assert(/^[A-Z]\d+(?:_\d+)*$/.test(c.code)&&listingId(c.url)===c.listingId&&/^[A-Za-z0-9_-]{8,80}$/.test(c.shopProductId),'商品未照合');
 assert(['sale','announce'].includes(c.phase)&&c.saleMode==='normal','通常セールの指示が必要です');
 assert(Number.isSafeInteger(c.price)&&c.price>=300&&Number.isSafeInteger(c.normalPrice)&&c.normalPrice>c.price,'確定価格が必要です');
 assert(Date.parse(c.endAt)>now&&Number.isFinite(c.createdAt)&&now-c.createdAt>=0&&now-c.createdAt<1800000,'指示の期限切れ');
 assert(typeof c.fallback==='string'&&c.fallback.length<=800&&c.fallback.includes(c.price.toLocaleString('ja-JP')+'円')&&c.fallback.includes(deadline(c.endAt)),'確定コメントと価格・期限が不一致');
 assert(typeof c.title==='string'&&c.title.length>0&&c.title.length<=500&&typeof c.description==='string'&&c.description.length>0&&c.description.length<=12000,'商品説明未確認');
 assert(/^[a-f0-9]{64}$/.test(c.csvHash),'CSV未確認');return c;
}
function key(c){return JSON.stringify([PROTOCOL,c.role,c.code,c.listingId,c.shopProductId,c.phase,c.price,c.normalPrice,c.endAt,c.csvHash,c.fallback]);}
function product(rows,j){const matches=rows.filter(r=>r['商品ID']===j.productId);assert(matches.length===1,'CSVの商品IDが一意ではありません');const r=matches[0];assert(r['SKU1_商品管理コード']===j.code,'CSV管理番号が一致しません');const title=normalize(r['商品名']),description=normalize(r['商品説明']);assert(title&&description,'商品名・説明がありません');return {title,description};}
function compose(c,quotes){validate(c);assert(Array.isArray(quotes)&&quotes.length>=1&&quotes.length<=2,'見どころを確認できません');let n=0;const seen=new Set();for(const q of quotes){assert(typeof q==='string'&&q===q.trim()&&q.length>=5&&q.length<=140,'見どころの長さを確認できません');assert((c.title.includes(q)||c.description.includes(q))&&!seen.has(q),'説明にない見どころです');assert(!/(?:[0-9０-９一二三四五六七八九十]+\s*枚目|[0-9０-９,，]+\s*円|[%％]|OFF|値下げ|セール|管理番号|購入希望|承認|https?:)/i.test(q),'価格・写真番号・取引案内を見どころに混ぜません');n+=q.length;seen.add(q);}assert(n<=180,'見どころが長すぎます');const lines=c.fallback.split('\n');lines.splice(3,0,quotes.join('\n'),'');const text=lines.join('\n');assert(text.length<=1000,'文字数超過');return text;}
const api={PROTOCOL,normalize,listingId,deadline,validate,key,product,compose};if(typeof module==='object'&&module.exports)module.exports=api;else root.RY132SaleAI=api;
})(typeof globalThis==='object'?globalThis:this);
