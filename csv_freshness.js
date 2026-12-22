/* Search uses only the latest imported CSV; historical records remain stored. */
(()=>{'use strict';
let pending=null,busy=false;
const parse=window.parseCsv,run=window.runImport;
// v3 rebuilds listing settings from the saved CSV once without replaying sales.
const projectionKey='ry_front_catalog_revision_v3';
function refreshSummary(){
  updateStats();
  if(typeof checkErrors==='function')checkErrors();
}
function project(r,rows){
  if(!rows?.length)throw Error('商品CSVとして読み取れません');
  const old=JSON.parse(localStorage.getItem('listing_mgr_v5')||'[]');
  const next=SingleCatalog.project(old,{source:true,catalog:rows});
  const raw=JSON.stringify(next);
  localStorage.setItem('listing_mgr_v5',raw);
  if(localStorage.getItem('listing_mgr_v5')!==raw)throw Error('検索データの保存確認に失敗しました');
  items=next;
  localStorage.setItem(projectionKey,r.revision);
  refreshSummary();
}
window.parseCsv=async function(text){
  pending=null;
  try{
    const name=window._csvFileName||'';
    if(!name)throw Error('CSVファイル名を確認してください');
    SingleWork.csv(SingleWork.empty(),text,name,Date.now());
    parse(text);
    if(!window.pendingRows?.length)throw Error('商品CSVとして読み取れません');
    pending={text,name,rows:JSON.stringify(window.pendingRows)};
    return true;
  }catch(e){window.pendingRows=[];document.getElementById('prev-area').textContent='取込停止：'+e.message;return false;}
};
window.runImport=async function(){
  if(busy||!pending||pending.rows!==JSON.stringify(window.pendingRows))return false;
  busy=true;
  try{
    const r=await SharedShopsCsv.publish(pending.text,pending.name,Date.now());
    const rows=JSON.parse(pending.rows);
    run();project(r,rows);
    localStorage.setItem('ry_front_csv_revision',r.revision);
    pending=null;
    if(typeof doSearch==='function')doSearch();
    return true;
  }catch(e){showToast('CSV取込失敗：'+e.message,7000);return false;}
  finally{busy=false;}
};
async function sync(){
  if(busy||pending)return;
  busy=true;
  try{
    const r=await SharedShopsCsv.read();
    if(!r||pending)return;
    const imported=localStorage.getItem('ry_front_csv_revision')===r.revision;
    if(!imported||localStorage.getItem(projectionKey)!==r.revision){
      window._csvFileName=r.name;
      SingleWork.csv(SingleWork.empty(),r.text,r.name,Date.now());
      parse(r.text);
      if(!window.pendingRows?.length)throw Error('共通CSVを読み取れません');
      // A one-time search migration must not replay sales or staff work.
      const rows=JSON.parse(JSON.stringify(window.pendingRows));
      if(!imported)run();
      else {
        // 自動復元のプレビューを次の手動インポートに持ち越さない。
        window.pendingRows=[];
        document.getElementById('prev-area').textContent='';
        document.getElementById('btn-import').style.display='none';
      }
      project(r,rows);
      localStorage.setItem('ry_front_csv_revision',r.revision);
    }else{
      items=JSON.parse(localStorage.getItem('listing_mgr_v5')||'[]');
      refreshSummary();
    }
    const label=document.getElementById('seed-info');if(label)label.textContent=r.name;
    const date=document.getElementById('csv-updated-at');if(date)date.textContent='CSV取込 '+r.importedAt+'（Drive最新確認は手動）';
    if(typeof doSearch==='function')doSearch();
  }catch(e){showToast('共通CSV反映失敗：'+e.message,7000);}
  finally{busy=false;}
}
window.addEventListener('focus',sync);
window.addEventListener('storage',e=>{if(e.key===SharedShopsCsv.KEY)sync();});
sync();
})();
