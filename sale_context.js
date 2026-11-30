(function(){'use strict';let serial=0,cachedHash='',cachedRows=null;
window.RY132SaleContext={async render(data,selected){const detail=document.getElementById('detail'),n=++serial;if(!detail)return;delete detail.dataset.saleContext;
try{if(!data||!selected)return;const N=NormalSales,s=N.replay(data.file,data.events),j=N.due(s,Date.now()).find(x=>x.id===selected);if(!j||j.platform!=='mercari'||!['sale','announce'].includes(j.task)||j.saleMode==='request')return;
const button=[...detail.querySelectorAll('button[data-copy-text]')].find(b=>/コメントをコピー$/.test(b.dataset.stepLabel||b.textContent)&&!/報告/.test(b.dataset.stepLabel||b.textContent));if(!button)return;
const shared=await SharedShopsCsv.read();if(n!==serial||!shared)return;
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(v=>v.toString(16).padStart(2,'0')).join('');
// Direct Shift-JIS imports use the original byte hash in the event; the shared record uses decoded UTF-8. The saved revision binds those two representations.
if(data.sharedCsvRevision!==shared.revision&&shared.hash!==s.csv?.sha256&&await hash('\ufeff'+shared.text)!==s.csv?.sha256)return;
if(cachedHash!==shared.hash){if(await hash(shared.text)!==shared.hash)return;cachedRows=ShopsCsvReview.parse(shared.text,'product').rows;cachedHash=shared.hash;}
const source=RY132SaleAI.product(cachedRows,j),now=Date.now(),c={protocol:RY132SaleAI.PROTOCOL,role:data.file.assignee,code:j.code,platform:j.platform,url:j.url,listingId:RY132SaleAI.listingId(j.url),shopProductId:j.productId,phase:j.task,saleMode:'normal',price:j.task==='sale'?j.target:j.salePrice,normalPrice:j.task==='sale'?j.before:j.normalPrice,endAt:j.task==='sale'?N.date(now+3*86400000)+'T00:00:00+09:00':j.endAt,fallback:button.dataset.copyText,csvHash:shared.hash,...source,createdAt:now};RY132SaleAI.validate(c,now);if(n!==serial||!button.isConnected)return;detail.dataset.saleContext=JSON.stringify(c);document.dispatchEvent(new Event('ry132-sale-context-ready'));
}catch{/* Existing copy and work flow remain available when source cannot be verified. */}}};
})();