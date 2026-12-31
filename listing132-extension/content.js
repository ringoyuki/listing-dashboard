(()=>{'use strict';
if(document.getElementById('ry132-capture-test-host'))return;
const host=document.createElement('div');host.id='ry132-capture-test-host';const root=host.attachShadow({mode:'closed'});
const style=document.createElement('style');style.textContent='[hidden]{display:none!important}:host{all:initial;position:fixed;right:12px;top:180px;width:290px;z-index:2147483000;font:14px Arial,sans-serif;color:#183449}section{background:white;border:2px solid #16758a;border-radius:10px;padding:14px;box-shadow:0 2px 12px #0002;max-height:75vh;overflow:auto}summary{font-weight:bold;cursor:pointer}label{display:block;margin-top:12px;font-weight:bold}input{box-sizing:border-box;width:100%;font:inherit;padding:7px;border:1px solid #a8b7c0;border-radius:4px;margin:5px 0}button{font:inherit;padding:8px;border:0;border-radius:5px;background:#21844c;color:white;cursor:pointer;width:100%}button:disabled{background:#87958d;cursor:default}p{font-size:12px;line-height:1.5;margin:8px 0}.refresh{background:#16758a;margin-top:12px}.hint{color:#687780}';
const section=document.createElement('section'),details=document.createElement('details'),summary=document.createElement('summary');const panelVersion=globalThis.chrome?.runtime?.getManifest?.().version;summary.textContent='出品管理132'+(panelVersion?'　v'+panelVersion:'');details.open=true;
const intro=document.createElement('p');intro.textContent='緑のボタンでコピー → 今のツールへ貼り付け';const status=document.createElement('p');status.setAttribute('role','status');
const fields={};function field(key,label,editable=false){const lab=document.createElement('label');lab.textContent=label;const input=document.createElement('input');input.setAttribute('aria-label',label);input.readOnly=!editable;input.placeholder='取得できませんでした';const copy=document.createElement('button');copy.textContent=label+'をコピー';copy.disabled=true;input.addEventListener('input',()=>{copy.disabled=!input.value.trim();});copy.addEventListener('click',async()=>{const text=input.value.trim();if(!text)return;try{await navigator.clipboard.writeText(text);copy.textContent='✓ コピー済み';copy.animate([{background:'#70d69a',boxShadow:'0 0 0 3px #baf2cf'},{background:'#21844c',boxShadow:'none'}],{duration:650});setTimeout(()=>copy.textContent='コピー',1500);status.textContent=label+'をコピーしました。そのまま貼り付けできます。';}catch{input.focus();input.select();status.textContent='コピーできませんでした。選択した値を Ctrl+C でコピーしてください。';}});const row=document.createElement('div');row.className='row';lab.className='field-label';row.append(input,copy);copy.textContent='コピー';copy.setAttribute('aria-label',label+'をコピー');details.append(lab,row);fields[key]={input,copy};}
details.append(summary,intro);field('url','商品URL');field('listingId','販路の商品ID');field('price','現在価格');field('state','販売状態');field('likes','いいね数',true);field('code','管理番号',true);field('brand','ブランド',true);field('hashtags','ハッシュタグ',true);
const age=document.createElement('p');age.textContent='出品から：不明';age.style.cssText='font-weight:bold;color:#16758a;margin:8px 0';details.append(age);
fields.code.input.placeholder='不明なら管理番号をここに貼り付け';fields.likes.input.placeholder='不明なら画面の件数を入力';
const action=document.createElement('div');action.className='action';details.append(action);function nextAction(){const state=fields.state.input.value,n=fields.likes.input.value.trim();action.textContent=state==='売り切れ'?'次：今のツールで売却済みを記録':state!=='販売中'?'次：販売状態を確認':!fields.code.input.value.trim()?'次：管理番号を貼り付け':!/^\d+$/.test(n)?'次：いいね数を確認':Number(n)<=2?'次：今のツールで値下げを確認':'次：既存コメントと今のツールの指示を確認';}for(const k of ['code','likes'])fields[k].input.addEventListener('input',nextAction);const hint=document.createElement('p');hint.className='hint';hint.textContent='管理番号・いいね数は修正できます。価格・実施判断は今のツールで確認。';const refresh=document.createElement('button');refresh.className='refresh';refresh.textContent='ページから再取得';details.append(hint,refresh,status);section.append(details);style.textContent+=':host{width:330px;top:160px}.row{display:flex;gap:6px;align-items:center}.row input{min-width:0;flex:1;margin:3px 0}.row button{width:70px;flex:none;padding:8px 4px}.field-label{font-size:12px;margin-top:6px}.action{margin-top:12px;padding:10px;background:#e8f5ec;border-left:4px solid #21844c;font-weight:bold;line-height:1.5}section{padding:12px}';root.append(style,section);globalThis.RY132PanelVisibility?.attach(host,root);document.documentElement.append(host);
let sellingPrice=null,priceBasis='current',listedAt=null,current='',dirty=new Set();
const priceNote=document.createElement('p');priceNote.style.cssText='color:#9a5200;font-weight:bold';fields.price.input.parentElement.after(priceNote);for(const k of ['code','likes','brand','hashtags'])fields[k].input.addEventListener('input',()=>dirty.add(k));
const flat=x=>Array.isArray(x)?x.flatMap(flat):x&&typeof x==='object'?[x,...flat(x['@graph']||[])]:[];
function canUseZero(ref,id,code,now){
 if(!code||ref?.code!==code||ref.platform!=='mercari'||ref.likeUrl!==id.url||ref.likeCount!=='0'||!(now>=ref.at&&now-ref.at<=1800000))return false;
 return ref.likeStamp?.slice(0,10)===new Date(now+32400000).toISOString().slice(0,10)
}
function heartCount(buttons,product){
 const values=new Set();
 for(const b of buttons){
 for(const s of [b.textContent,b.getAttribute('aria-label'),b.getAttribute('title')]){
 const m=s?.normalize('NFKC').trim().match(/^(?:いいね[！!]?(?:数)?[\s:：]*)?(\d+|\d{1,3}(?:,\d{3})+)\s*件?(?:のいいね)?$/);
 if(m)values.add(m[1].replaceAll(',',''))
 }}
 if(!values.size)for(const x of [].concat(product.interactionStatistic||[])){
 if(/(?:^|\/)LikeAction$/.test(x?.interactionType?.['@type']||x?.interactionType)&&/^\d+$/.test(String(x.userInteractionCount)))values.add(String(x.userInteractionCount))
 }
 return values.size===1?[...values][0]:null
}
function set(k,v){if(dirty.has(k))return;fields[k].input.value=v==null?'':String(v);fields[k].copy.disabled=v==null||String(v)==='';}
let pageCode=null;
function acquire(force=false){pageCode=null;listedAt=null;age.textContent='出品から：不明';age.removeAttribute('title');const id=RY132CaptureTest.identify(location.href);host.style.display=id?'':'none';if(!id){for(const k of Object.keys(fields))set(k,null);return;}if(current!==id.url){saleSelect.value='selling';}if(current!==id.url){dirty.clear();current=id.url;for(const k of Object.keys(fields))set(k,null);}set('url',id.url);set('listingId',id.listing_id);moveBar.textContent='⠿ ここをつかんで移動 ｜ '+({mercari:'メルカリ',rakuma:'ラクマ',yahoo_flea:'Yahoo!フリマ',shops:'Shops'}[id.platform]||id.platform);
const docs=[...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(s=>{try{return flat(JSON.parse(s.textContent));}catch{return [];}});
const products=docs.filter(p=>[p['@type']].flat().includes('Product')).filter(p=>{const o=Array.isArray(p.offers)?(p.offers.length===1?p.offers[0]:null):p.offers;const urls=[p.url,o?.url].filter(v=>typeof v==='string');const heading=document.querySelector('h1.item__name');const rakumaBound=id.platform==='rakuma'&&!urls.length&&heading&&heading.textContent.trim()===String(p.name||'').trim()&&docs.filter(v=>[v['@type']].flat().includes('Product')).length===1;return (urls.length?urls.every(u=>RY132CaptureTest.identify(u)?.url===id.url):rakumaBound)&&(p.productID==null||String(p.productID)===id.listing_id);});
if(!products.length&&id.platform==='shops'&&location.hostname==='mercari-shops.com'){
const h=[...document.querySelectorAll('h1,h2,h3,[role=heading]')].filter(e=>e.innerText.trim()&&document.title.startsWith(e.innerText.trim()));const edit=[...document.querySelectorAll('a[href]')].some(a=>a.getAttribute('href')===location.pathname.replace(/\/$/,'')+'/edit'||a.href===location.origin+location.pathname.replace(/\/$/,'')+'/edit');
if(h.length===1&&edit){const text=document.body.innerText;const start=text.indexOf(h[0].innerText);const end=text.indexOf('ショップ情報',start);const main=start>=0?text.slice(start,end>start?end:undefined):'';const price=main.match(/(?:[¥￥]\s*)?([\d,]+)\s*円?\s*送料込み\s*[（(]出品者負担[）)]/);const desc=main.match(/商品の説明\s*([\s\S]*?)(?=\nカテゴリー\n|$)/);const brand=main.match(/\nブランド\s*\n([^\n]+)/);if(price&&desc)products.push({'@type':'Product',name:h[0].innerText,description:desc[1],brand:brand?.[1]||'',offers:{priceCurrency:'JPY',price:Number(price[1].replace(/,/g,'')),availability:/在庫残り[1-9]\d*点/.test(main)?'https://schema.org/InStock':null}});}
}
if(products.length!==1){for(const k of ['price','state','likes','code','brand','hashtags'])set(k,null);nextAction();status.textContent='商品情報を確認できません。URL以外は未取得です。';return;}
const p=products[0];set('brand',typeof p.brand==='string'?p.brand:typeof p.brand?.name==='string'?p.brand.name:null);set('hashtags',[...new Set((String(p.description||'').match(/#[^\s#<>]+/g)||[]))].join(' '));const published=typeof p.datePublished==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(p.datePublished)?Date.parse(p.datePublished):NaN;const now=Date.now();if(Number.isFinite(published)&&published<=now){listedAt=new Date(published).toISOString();age.textContent='出品から '+Math.floor((now-published)/86400000)+'日';age.title='出品日時：'+new Date(published).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});}const o=Array.isArray(p.offers)?p.offers[0]:p.offers;const amount=Number(o?.price);set('price',o?.priceCurrency==='JPY'&&String(o.price).trim()&&Number.isSafeInteger(amount)&&amount>0?amount:null);sellingPrice=Number(fields.price.input.value)||null;priceBasis='current';priceNote.textContent='';
fields.price.input.readOnly=id.platform==='shops';fields.price.input.setAttribute('aria-label','現在価格');fields.price.input.parentElement.previousElementSibling.textContent='現在価格';
if(id.platform==='shops'){
 const saleText=(document.body.innerText||'').split('商品の説明')[0];
 const resolved=RY132ShopsPrice.resolve(id.listing_id,sellingPrice,/タイムセール/.test(saleText),Date.now());
 priceBasis=resolved.basis;dirty.delete('price');set('price',resolved.price);
 fields.price.input.parentElement.previousElementSibling.textContent=priceBasis==='current'?'現在価格':'セール前価格（コピー用）';
 fields.price.input.setAttribute('aria-label',priceBasis==='current'?'現在価格':'セール前価格（コピー用）');
 priceNote.textContent=priceBasis==='csv-before-sale'?'販売中 '+sellingPrice.toLocaleString()+'円 ／ コピーはセール前 '+resolved.price.toLocaleString()+'円':priceBasis==='unknown'?'タイムセール中：セール前価格をCSVで確認できません。コピーを停止しています。':'';
}
const codes=RY132CaptureTest.codes(p.description);pageCode=codes.length===1?codes[0]:null;set('code',pageCode);
const states={'https://schema.org/InStock':'販売中','http://schema.org/InStock':'販売中','https://schema.org/SoldOut':'売り切れ','http://schema.org/SoldOut':'売り切れ'};set('state',states[o?.availability]||null);
if(id.platform==='mercari'){const live=heartCount(document.querySelectorAll('button[data-testid="icon-heart-button"]'),p);
const zero=live===null&&canUseZero(selectedProduct,id,pageCode,Date.now());
set('likes',zero?'0':live);
if(zero&&!dirty.has('likes'))priceNote.textContent='いいね0件は本日の統計取得時。現在と異なる場合は件数を修正してください。';}else if(id.platform==='rakuma'){const buttons=[...document.querySelectorAll('#js-like-button')];const values=buttons.map(b=>b.textContent.match(/いいね\s*([\d,]+)\s*件/)).filter(Boolean);set('likes',values.length===1?values[0][1].replace(/,/g,''):null);}else if(id.platform==='shops'){const values=[...document.querySelectorAll('button')].filter(b=>b.querySelector('svg')&&/^\d+$/.test(b.textContent.trim()));set('likes',values.length===1?values[0].textContent.trim():null);}else if(id.platform==='yahoo_flea'){
const rows=[...document.querySelectorAll('tr')];const cells=label=>rows.filter(r=>r.querySelector('th')?.textContent.trim()===label).map(r=>r.querySelector('td')?.textContent.trim()).filter(Boolean);
const counts=cells('いいね数');const buttons=[...document.querySelectorAll('button[data-cl-params]')].filter(b=>b.getAttribute('data-cl-params').includes('_cl_link:like;')&&!b.closest('a'));const publicCounts=buttons.map(b=>b.parentElement.querySelector('p')?.textContent.trim()).filter(v=>/^\d[\d,]*$/.test(v||''));const values=counts.length?counts:publicCounts;set('likes',values.length===1&&/^\d[\d,]*$/.test(values[0])?values[0].replace(/,/g,''):null);
const brands=cells('ブランド');if(brands.length===1)set('brand',brands[0]);
const dates=[...document.querySelectorAll('p')].map(e=>e.textContent.match(/^出品日時：[\s]*(\d{4})年(\d{1,2})月(\d{1,2})日\s+(\d{2}):(\d{2})$/)).filter(Boolean);if(dates.length===1){const m=dates[0],stamp=Date.parse(m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')+'T'+m[4]+':'+m[5]+':00+09:00');if(Number.isFinite(stamp)&&stamp<=Date.now()){listedAt=new Date(stamp).toISOString();age.textContent='出品から '+Math.floor((Date.now()-stamp)/86400000)+'日';age.title=dates[0][0];}}
}else set('likes',null);
nextAction();const missing=['price','state','likes','code'].filter(k=>!fields[k].input.value.trim());status.textContent=missing.length?'不足している欄に直接入力してください。手で直した値は保持します。':'自動取得済み。内容とコメントを確認して、まとめてコピーしてください。';}

// Move only our own host. Never alter marketplace or other extension elements.
const moveBar=document.createElement('div');moveBar.textContent='⠿ ここをつかんで移動';moveBar.style.cssText='position:sticky;top:0;z-index:2;box-shadow:0 -10px 0 10px white;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none;padding:8px;background:#e8f1f4;margin:-4px -4px 10px;border-radius:5px;font-weight:bold';section.prepend(moveBar);moveBar.draggable=false;moveBar.addEventListener('dragstart',e=>e.preventDefault());
const positionKey='ry132_capture_panel_position_v1';let drag=null,moved=false;
function place(x,y){const r=host.getBoundingClientRect();host.style.right='auto';host.style.left=Math.max(0,Math.min(x,innerWidth-r.width))+'px';host.style.top=Math.max(0,Math.min(y,innerHeight-40))+'px';section.style.maxHeight=Math.max(100,innerHeight-parseFloat(host.style.top)-12)+'px';}
moveBar.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();const r=host.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top};moved=false;moveBar.setPointerCapture(e.pointerId);});
moveBar.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(moved){e.preventDefault();place(drag.left+dx,drag.top+dy);}});
moveBar.addEventListener('pointerup',()=>{if(drag&&moved){try{chrome.storage.local.set({[positionKey]:{x:parseFloat(host.style.left),y:parseFloat(host.style.top)}}).catch(()=>{});}catch{}}drag=null;});
moveBar.addEventListener('pointercancel',()=>{drag=null;});summary.addEventListener('click',e=>{if(moved){e.preventDefault();moved=false;}});
try{chrome.storage.local.get(positionKey).then(v=>{const p=v[positionKey];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))place(p.x,p.y);}).catch(()=>{});}catch{}
window.addEventListener('resize',()=>{const r=host.getBoundingClientRect();place(innerWidth-r.width-12,r.top);});
const saleLabel=document.createElement('label');saleLabel.textContent='コメントを含む販売状態';saleLabel.className='field-label';const saleSelect=document.createElement('select');saleSelect.setAttribute('aria-label','コメントを含む販売状態');saleSelect.style.cssText='width:100%;padding:7px;margin:4px 0';for(const [value,text] of [['','確認して選択'],['selling','販売中（セールコメントなし）'],['sale','セール中（継続）'],['old_sale','古いセールを終了して次へ'],['relisting','再出品・掲載終了コメントあり'],['sold','この販路で売却済み'],['reincarnating','転生出品中'],['unknown','判断できない（オーナーへ相談）']].filter(([value])=>RY132CaptureTest.identify(location.href)?.platform!=='yahoo_flea'||!['sale','old_sale','relisting'].includes(value))){const option=document.createElement('option');option.value=value;option.textContent=RY132CaptureTest.identify(location.href)?.platform==='yahoo_flea'&&value==='selling'?'販売中':text;saleSelect.append(option);}const bulk=document.createElement('button');bulk.textContent='確認済み・まとめてコピー';bulk.style.marginTop='8px';details.insertBefore(saleLabel,action);details.insertBefore(saleSelect,action);details.insertBefore(bulk,action);
for(const key of ['url','state']){fields[key].input.readOnly=false;fields[key].input.addEventListener('input',()=>dirty.add(key));}
saleSelect.value='selling';const copyReason=document.createElement('p');copyReason.setAttribute('role','status');details.insertBefore(bulk,intro.nextSibling);details.insertBefore(copyReason,bulk);details.insertBefore(status,bulk.nextSibling);let selectedProduct=null,identitySignature='';
const pin=document.createElement('div');pin.hidden=true;pin.className='pinpoint';pin.setAttribute('role','status');section.append(pin);
style.textContent+='.pinpoint{line-height:1.55;font-size:14px}.pinpoint h3{font-size:15px;margin:6px 0;color:#116475}.pinpoint strong{font-size:18px;display:block}.pinpoint p{margin:7px 0;overflow-wrap:anywhere}.pinpoint .sub{font-size:12px;color:#4b6370}.pinpoint .note{background:#e9f5f4;border-left:3px solid #16758a;padding:9px}.pinpoint .warning{background:#fff1e8;border-left:3px solid #ac4315;color:#862f10;padding:9px}';
let pinTag='';
function showPinpoint(){
 const ref=selectedProduct,here=RY132CaptureTest.identify(location.href);
 const shop=here?.platform==='shops'&&ref?.shop&&ref.shop===here.listing_id;
 const use=ref?.mode==='pinpoint'&&(here?.platform==='mercari'||shop);
 pin.hidden=!use;details.hidden=!!use;
 if(!use){pinTag='';pin.replaceChildren();return false;}
 bulk.disabled=true;photoConfirmed.checked=false;
 const lines=document.createDocumentFragment();let buttons=null;
 function line(tag,text,cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;lines.append(n);}
 line('h3','ピンポイントセール ｜ '+(shop?'Shops照合':'メルカリ'));
 if(panelVersion)line('p','出品管理132　v'+panelVersion,'sub');
 const mismatch=!shop&&ref.id!==here.listing_id;
 const val=k=>dirty.has(k)?'':fields[k].input.value.trim();
 const state=val('state'),price=val('price'),likes=val('likes');
 if(Date.now()-ref.at>1800000){
  line('p','オーナー画面に戻り、選択中の商品を確認してください。','warning');
 }else if(mismatch||!pageCode||pageCode!==ref.code){
  line('p','選択中　'+ref.code+' ／ '+(shop?ref.shop:ref.id));
  line('p','このページ　'+(pageCode||'管理番号未取得')+' ／ '+here.listing_id);
  line('p',mismatch?'別の商品ページです。選択した商品のリンクから開いてください。':!pageCode?'管理番号を読み取れません。商品説明で確認してください。':'管理番号が違います。価格変更・投稿は止めてください。','warning');
 }else{
  line('strong',ref.code);
  line('p',shop?'Shops商品ID・管理番号が一致':'商品ID・管理番号が一致　'+ref.id,'sub');
  if(shop)line('p','ここでは在庫を確認します。セール作業は個人メルカリで行います。','note');
  else{
   line('p','表示価格　'+(/^\d+$/.test(price)?Number(price).toLocaleString('ja-JP')+'円':'未取得')+'　いいね '+(/^\d+$/.test(likes)?likes+'件':'未取得'));
   if(ref.phase==='sold')line('p','売却記録済みです。作業は不要です。','note');
   else if(state==='売り切れ')line('p','売り切れです。オーナー画面で「売却済み」を記録してください。','warning');
   else if(ref.phase==='history')line('p','開始記録があります。再投稿せず、オーナー画面で次の作業を確認してください。','note');
   else if(state!=='販売中'||!price)line('p','販売状態と価格を商品ページで確認してください。','warning');
   else if(ref.phase==='start'){
    if(!ref.plan)line('p','オーナー画面を一時保存して再読み込みし、この候補を選び直してください。','warning');
    else if(!canCopyDaily(ref,price,state))line('p','価格または期限が変わりました。オーナー画面で再確認してください。','warning');
    else{
     buttons=document.createElement('div');lines.append(buttons);
     line('p','価格を変更してからコメントを投稿し、作業画面で実施済みを保存してください。','note');
    }
   }
   else line('p','現在価格といいね数を確認し、オーナー画面の案内に従ってください。','note');
   if(ref.phase==='start'&&state==='販売中')line('p','変更・投稿済みなら繰り返さないでください。','sub');
  }
 }
 const refreshPin=document.createElement('button');refreshPin.type='button';refreshPin.textContent='表示を再確認';refreshPin.onclick=()=>{acquire(true);checkCopy();readSelectedProduct();};lines.append(refreshPin);
 const tag=JSON.stringify([lines.textContent,ref,!!buttons]);
 if(pinTag!==tag){
  if(buttons){
   const {area,body}=makeWorkArea(),p=ref.plan;buttons.append(area);
   renderWork(body,{code:ref.code,id:ref.id,platform:'mercari',actions:[
    {label:'金額 '+p.price.toLocaleString('ja-JP')+'円をコピー',text:String(p.price)},
    {label:'セールコメントをコピー',text:p.comment}
   ]},ref);
  }
  pin.replaceChildren(lines);pinTag=tag;
 }
 return true;
}
const photoLabel=document.createElement('label'),photoConfirmed=document.createElement('input');photoConfirmed.type='checkbox';photoConfirmed.style.width='auto';photoLabel.append(photoConfirmed,document.createTextNode('写真一致を確認済み'));photoLabel.hidden=true;details.insertBefore(photoLabel,bulk.nextSibling);photoConfirmed.addEventListener('change',checkCopy);const identityNotice=document.createElement('p');identityNotice.setAttribute('role','alert');details.insertBefore(identityNotice,bulk.nextSibling);function identityProblem(){const id=RY132CaptureTest.identify(fields.url.input.value),actual=fields.code.input.value.trim();if(!selectedProduct||selectedProduct.mode==='pinpoint'||Date.now()-selectedProduct.at>1800000)return '';if(!actual)return '管理番号を確認してください';if(selectedProduct.code!==actual)return '番号不一致。Shopsの写真を確認してください。通常作業の選択は '+selectedProduct.code+' ／ このページ '+actual+'。';if(id&&selectedProduct.platform!==id.platform)return '販路が違います：ツールで同じ販路を選んでください';return '';}
let contextExpired=false;
function requireReload(){pin.hidden=true;details.hidden=false;contextExpired=true;bulk.disabled=true;status.textContent='拡張が更新されました。このページを再読み込みしてください。';}
async function readSelectedProduct(){if(contextExpired)return;try{selectedProduct=(await chrome.storage.local.get('ry132_selected_product_v1')).ry132_selected_product_v1||null;acquire();checkCopy();}catch(e){if(/Extension context invalidated/i.test(String(e))){requireReload();return;}status.textContent='ツールとの接続を確認できません。ページを再読み込みしてください。';bulk.disabled=true;}}
chrome.storage.onChanged?.addListener((changes,area)=>{if(area==='local'&&changes.ry132_selected_product_v1)readSelectedProduct();});window.addEventListener('focus',readSelectedProduct);readSelectedProduct();function checkCopy(){if(contextExpired){requireReload();return;}if(showPinpoint())return;const id=RY132CaptureTest.identify(fields.url.input.value);set('listingId',id?.listing_id);const missing=[];if(priceBasis==='unknown')missing.push('CSVのセール前価格');if(!id)missing.push('商品URL');if(!id?.listing_id||fields.listingId.input.value!==id.listing_id)missing.push('商品ID');if(!['販売中','売り切れ'].includes(fields.state.input.value.trim()))missing.push('商品の販売状態');if(!RY132CaptureTest.code(fields.code.input.value))missing.push('管理番号');if(!fields.price.input.value.trim()||!Number.isSafeInteger(Number(fields.price.input.value))||Number(fields.price.input.value)<300)missing.push('現在価格');if(!/^\d+$/.test(fields.likes.input.value.trim()))missing.push('いいね数');if(!saleSelect.value)missing.push('販売状態');const identityError=identityProblem();const signature=JSON.stringify([selectedProduct?.code,selectedProduct?.platform,fields.code.input.value,fields.url.input.value]);if(signature!==identitySignature){identitySignature=signature;photoConfirmed.checked=false;}photoLabel.hidden=!identityError.startsWith('番号不一致');identityNotice.textContent=identityError;fields.code.input.style.color=identityError.startsWith('番号不一致')?'#b42318':'';fields.code.input.style.fontWeight=identityError.startsWith('番号不一致')?'bold':'';identityNotice.style.cssText=identityError?"color:#b42318;background:#fff0ee;border:2px solid #b42318;padding:10px;font-weight:bold":"";bulk.disabled=missing.length>0||!!identityError&&!(identityError.startsWith('番号不一致')&&photoConfirmed.checked);copyReason.textContent=missing.length?'コピーできません：'+missing.join('・')+'を入力してください。':'';}for(const f of Object.values(fields))f.input.addEventListener('input',checkCopy);saleSelect.addEventListener('change',checkCopy);
fields.price.input.readOnly=false;fields.price.input.addEventListener('input',()=>dirty.add('price'));
bulk.addEventListener('click',async()=>{try{await readSelectedProduct();if(contextExpired||!pin.hidden)return;if(priceBasis==='unknown')throw Error('セール前価格をCSVで確認してください');const identityError=identityProblem();if(identityError&&!(identityError.startsWith('番号不一致')&&photoConfirmed.checked))throw Error(identityError);const id=RY132CaptureTest.identify(fields.url.input.value),code=RY132CaptureTest.code(fields.code.input.value),rawPrice=fields.price.input.value.trim(),rawLikes=fields.likes.input.value.trim(),price=Number(rawPrice),likes=Number(rawLikes);if(!id||fields.listingId.input.value!==id.listing_id||!['販売中','売り切れ'].includes(fields.state.input.value.trim())||!code||!rawPrice||!/^\d+$/.test(rawLikes)||!Number.isSafeInteger(price)||price<300||!Number.isSafeInteger(likes)||likes<0||!saleSelect.value)throw Error('管理番号・価格・いいね数・販売状態を確認してください');await navigator.clipboard.writeText(JSON.stringify({format:'ry132-capture-v1',photoConfirmed:!photoLabel.hidden&&photoConfirmed.checked,expectedCode:selectedProduct?.code||null,platform:id.platform,listingId:id.listing_id,brand:fields.brand.input.value.trim(),hashtags:fields.hashtags.input.value.trim(),code,url:id.url,price,sellingPrice,priceBasis,likes,state:saleSelect.value,listedAt:id.url===current?listedAt:null,capturedAt:new Date().toISOString()}));bulk.textContent='✓ コピーしました';bulk.animate([{background:'#70d69a',boxShadow:'0 0 0 4px #baf2cf'},{background:'#21844c',boxShadow:'0 0 0 0 transparent'}],{duration:650});setTimeout(()=>{bulk.textContent='確認済み・まとめてコピー';},1800);status.textContent='コピー済み：'+code+'。作業ツールの「拡張機能からまとめて貼り付け」欄で Ctrl+V。';}catch(e){status.textContent=e.message;}});
refresh.textContent='再取得';refresh.addEventListener('click',()=>{refresh.textContent='再取得中…';refresh.animate([{background:'#5dc4d2',boxShadow:'0 0 0 3px #c7eef2'},{background:'#16758a',boxShadow:'none'}],{duration:650});setTimeout(()=>refresh.textContent='再取得',800);});
refresh.addEventListener('click',()=>{acquire(true);checkCopy();if(fields.code.input.value||RY132CaptureTest.identify(location.href)?.platform!=='mercari')return;
const candidates=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='もっと見る'&&b.getClientRects().length&&/コンディション|管理番号|商品の説明/.test(b.parentElement?.parentElement?.textContent||''));
if(candidates.length===1){candidates[0].click();setTimeout(()=>{acquire(true);checkCopy();},350);}else status.textContent='管理番号を取得できません。説明の番号を貼り付けてください。';});
intro.textContent='内容を確認 → まとめてコピー\n→ ツールへ貼り付け';intro.style.whiteSpace='pre-line';hint.textContent='不足・間違いは欄に直接入力できます。手で直した値は再取得でも保持します。販売状態はコメントも確認してください。';
style.textContent+=':host{width:300px}section{padding:10px}.field-label{margin-top:5px}.row input{padding:5px}.row button{padding:6px 4px;width:60px}.action{margin-top:8px;padding:8px}.refresh{margin-top:6px;padding:6px}';

function makeWorkArea(){
 const area=document.createElement('details');area.open=true;
 area.style.cssText='border:1px solid #16758a;border-radius:6px;padding:8px;margin:10px 0';
 const title=document.createElement('summary');title.textContent='次の価格・セール文';
 const body=document.createElement('div');area.append(title,body);return {area,body};
}
const {area:workArea,body:workBody}=makeWorkArea();workArea.hidden=true;bulk.after(workArea);
function dayJst(){return new Date(Date.now()+9*3600000).toISOString().slice(0,10);}
function canCopyDaily(ref,price,state){
 const plan=ref?.plan,here=RY132CaptureTest.identify(location.href);
 return !contextExpired&&here?.platform==='mercari'&&ref.mode==='pinpoint'&&ref.phase==='start'&&plan&&
  here.listing_id===ref.id&&plan.id===ref.id&&plan.code===ref.code&&ref.code===pageCode&&plan.shop===ref.shop&&
  ref.source&&Date.now()-ref.at<1800000&&plan.day===dayJst()&&plan.end>=plan.day&&
  state==='販売中'&&[plan.base,plan.price].includes(Number(price))&&!!plan.comment;
}
function confirmDaily(ref){
 const key='ry132_daily_check:'+crypto.randomUUID();
 return new Promise(resolve=>{
  let done=false;
  function finish(ok){
   if(done)return;
   done=true;clearTimeout(timer);
   try{chrome.storage.onChanged.removeListener(listen);chrome.storage.local.remove(key).catch(()=>{});}catch{}
   resolve(ok);
  }
  function listen(changes,area){
   const answer=changes[key]?.newValue;
   if(area==='local'&&typeof answer?.ok==='boolean')finish(answer.ok);
  }
  const timer=setTimeout(()=>finish(false),8500);
  chrome.storage.onChanged.addListener(listen);
  chrome.storage.local.set({[key]:{source:ref.source,at:ref.at}}).catch(()=>finish(false));
 });
}
async function checkLiveCopy(ref,b,isPrice){
 const ok=await confirmDaily(ref);
 const fresh=(await chrome.storage.local.get('ry132_selected_product_v1')).ry132_selected_product_v1;
 acquire();checkCopy();
 const price=fields.price.input.value;
 return ok&&b.isConnected&&!pin.hidden&&JSON.stringify(fresh)===JSON.stringify(ref)&&
   canCopyDaily(ref,price,fields.state.input.value)&&!dirty.has('price')&&
   (!isPrice||Number(price)===ref.plan.base);
}
// Both workflows share layout, preview, ordering, copy and feedback. Only the
// normal dashboard consumes step receipts. Neither copy completes a listing.
function renderWork(body,job,daily=null){
 body.replaceChildren();
 const label=document.createElement('p');label.textContent=job.code+'／作業指示';body.append(label);
 const notice=document.createElement('p');notice.setAttribute('role','status');notice.hidden=true;
 let copying=false;
 for(const [i,a]of job.actions.entries()){
  if(job.saleContext?.role==='OWNER'&&job.platform==='mercari'&&/コメントをコピー$/.test(a.label)&&!a.label.includes('報告'))continue;
  const b=document.createElement('button');b.type='button';b.textContent=a.label;b.style.marginTop='8px';
  const atTarget=daily&&i===0&&Number(fields.price.input.value)===daily.plan.price;
  if(atTarget){b.disabled=true;b.textContent='現在の表示価格 '+daily.plan.price.toLocaleString('ja-JP')+'円';}
  b.onclick=async()=>{
   if(copying||b.disabled||!b.isConnected)return;
   copying=true;notice.hidden=true;
   try{
    if(daily){
     b.textContent='確認中…';
     if(!await checkLiveCopy(daily,b,i===0)){
      b.textContent=a.label;notice.textContent='コピーを停止しました。オーナー画面で候補・金額を確認してください。';notice.hidden=false;return;
     }
    }
    await navigator.clipboard.writeText(a.text);
    if(!daily)await chrome.storage.local.set({['ry132_copy_receipt:'+job.id]:{signature:JSON.stringify([job.code,job.id,job.day,job.actions]),index:i,at:Date.now()}});
    b.textContent='✓ コピーしました';b.animate([{background:'#70d69a'},{background:'#21844c'}],{duration:650});
    clearTimeout(b._reset);b._reset=setTimeout(()=>b.textContent='✓ '+a.label,1500);
   }catch{b.textContent='コピーできませんでした';}
   finally{copying=false;}
  };
  body.append(b);
  if(a.label.includes('コメント')){
   const more=document.createElement('details'),summary=document.createElement('summary'),p=document.createElement('p');
   p.textContent=a.text;p.style.whiteSpace='pre-wrap';summary.textContent='コメント全文を見る';more.append(summary,p);body.append(more);
  }
 }
 body.append(notice);
 if(!daily)RY132SaleAIUI.mount(body,job,()=>fields.state.input.value==='販売中'&&fields.code.input.value.trim()===job.code);
}
let workSignature='';
window.addEventListener('ry132-work-data',e=>{
 const job=e.detail,id=RY132CaptureTest.identify(location.href);
 const valid=job&&id?.listing_id===job.id&&id?.platform===(job.platform||'mercari');
 const sig=JSON.stringify(valid?job:null);if(sig===workSignature)return;
 workSignature=sig;workBody.replaceChildren();workArea.hidden=!valid;if(!valid)return;
 workArea.open=true;renderWork(workBody,job);
});
bulk.addEventListener('click',()=>{if(bulk.disabled||!workArea.hidden)return;workArea.hidden=false;workArea.open=true;workBody.textContent='ツールへ貼り付け → 次へ。決まった価格・セール文をここに表示します。';});

acquire();checkCopy();let timer;new MutationObserver(records=>{if(records.every(r=>r.target===host||host.contains(r.target)))return;clearTimeout(timer);timer=setTimeout(()=>{acquire();checkCopy();},400);}).observe(document.body,{childList:true,subtree:true,characterData:true});
})();