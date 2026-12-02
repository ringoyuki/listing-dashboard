(()=>{'use strict';
const results=document.getElementById('results'),panel=document.querySelector('.search-panel');
if(!results||!panel||typeof window.doSearch!=='function')return;
// Remove only obsolete recent searches; preserve work and login history.
try{localStorage.removeItem('ry132_recent_search_v1');}catch{}
const area=document.createElement('div');area.id='search-categories';area.setAttribute('aria-label','ハッシュタグでカテゴリーを選択');
area.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px';panel.append(area);
function render(){
  area.replaceChildren();
  const code=document.getElementById('inp-code').value.trim(),title=document.getElementById('inp-title').value.trim();
  const current=items.filter(x=>searchTextMatches(x,code,title)&&searchStatusMatches(x)),counts=new Map();
  area.style.display=current.length?'flex':'none';
  if(!current.length)return;
  const label=document.createElement('span');label.textContent='検索結果のカテゴリー';area.append(label);
  current.forEach(x=>{const tag=String(x.category||'').trim();counts.set(tag,(counts.get(tag)||0)+1);});
  const total=current.length;
  function button(value,text,count,tip){
    const b=document.createElement('button');b.type='button';b.className='pbtn pbtn-code';b.textContent=text+'（'+count+'）';b.title=tip||text;
    const selected=searchCategory===value;b.setAttribute('aria-pressed',String(selected));
    if(selected)b.style.cssText='background:#176e80;border-color:#67e8f9;color:#fff';
    b.onclick=()=>{searchCategory=value;window.doSearch();};
    area.append(b);
  }
  button('*','すべて',total);
  [...counts].filter(([tag])=>tag).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja')).forEach(([tag,count])=>{
    button(tag,tag.replace(/^[#＃]yuki/i,'').replace(/^[#＃]/,''),count,tag);
  });
  if(counts.has(''))button('__untagged__','タグなし',counts.get(''));
}
window.refreshSearchCategories=render;
const stats=window.updateStats;
if(typeof stats==='function')window.updateStats=function(){const result=stats.apply(this,arguments);render();return result;};
function mark(){results.querySelectorAll('.rcard-info .rcode,.rcard-info .rtitle').forEach(e=>{e.tabIndex=0;e.setAttribute('role','button');e.title=e.classList.contains('rcode')?'管理番号をコピー':'商品名をコピー';e.setAttribute('aria-label',e.title+'：'+e.textContent);e.style.cursor='pointer';});}
async function copy(e){const t=e.target.closest('.rcard-info .rcode,.rcard-info .rtitle');if(!t||!results.contains(t))return;try{await navigator.clipboard.writeText(t.textContent);showToast((t.classList.contains('rcode')?'管理番号':'商品名')+'をコピーしました');}catch{showToast('コピーできませんでした');}}
results.addEventListener('click',copy);results.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.rcode,.rtitle')){e.preventDefault();copy(e);}});
new MutationObserver(mark).observe(results,{childList:true,subtree:true});mark();render();
})();