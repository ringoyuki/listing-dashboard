(async () => {'use strict';await RYDurableStorage.ready;const DB = RYDurableStorage;await (window.OwnerEntryReady || Promise.resolve());if (new URL(location.href).searchParams.get('normal') !== '1') return;const params = new URL(location.href).searchParams,worker = params.get('worker'),owner = params.get('owner') === '1';if(window.NormalSales?.release!=='20261229-single-queue-1'){
   const warning=document.createElement('p');warning.textContent='読み込み版が一致しません。Ctrl＋Shift＋R で画面を更新してください。';warning.setAttribute('role','alert');document.body.prepend(warning);return;
  }
  const N = NormalSales,KEY = 'ry_normal_sales_v1' + (['A', 'B', 'OWNER'].includes(worker) ? '_' + (owner ? 'owner_' : 'staff_') + worker : ''),P = { mercari: 'メルカリ', rakuma: 'ラクマ', yahoo_flea: 'Yahoo!フリマ' };let recovery = null;let taskFilter = worker==='OWNER'&&params.get('reaction')==='1'?'reaction':'all';let reviewing = null;let data = null,msg = '',selected = null,editing = null,ending = false,mode = owner ? 'owner' : 'staff',fault = false,pendingCsv = null,pendingSharedCsv = null;const $ = (x) => document.getElementById(x),el = (t, v, p) => {const n = document.createElement(t);n.textContent = v || '';if (p) p.append(n);return n;};function button(t, fn, p, disabled = false) {const b = el('button', t, p);b.disabled = disabled || fault;b.onclick = async () => {if (window.RY132Saving) return;window.RY132Saving = true;b.disabled = true;const draft = snapshot();let error = '';try {if(b.closest('#detail'))await staffGate([selected]);await fn();} catch (e) {error = msg = e.message;restoreDraft = draft;}window.RY132Saving = false;await render();if (error) {const note = el('p', error, $('detail'));note.setAttribute('role', 'alert');note.style.cssText = 'color:#ff8a8a;font-weight:bold';note.scrollIntoView({ block: 'nearest' });}};return b;}function input(t, type, p) {const l = el('label', t, p),n = el('input', '', l);n.type = type;n.setAttribute('aria-label', t);return n;}function select(t, opts, p) {const l = el('label', t, p),n = el('select', '', l);n.setAttribute('aria-label', t);for (const [v, s] of opts) {const o = el('option', s, n);o.value = v;}return n;}
  // UI snapshots are read-only; changed file/events references invalidate the cache.
  let currentSnapshot = null, contextSnapshot = null;
  function currentState() {if (!data) return null;if (!currentSnapshot || currentSnapshot.file !== data.file || currentSnapshot.events !== data.events) currentSnapshot = {file: data.file, events: data.events, value: N.replay(data.file, data.events)};return currentSnapshot.value;}

  const responsibility=window.OwnerResponsibility;
  const staffPage=()=>data&&['A','B'].includes(data.file.assignee)&&!owner;
  async function staffGate(ids,force=true){
    if(!staffPage())return;
    if(!responsibility)throw Error('担当情報を読み込めません。ページを再読み込みしてください。');
    const items=currentState().items.filter(j=>ids.includes(j.id));
    await responsibility.assertStaff(items);
  }
  function responsibilityBanner(){
    let area=document.getElementById('owner-responsibility-banner');
    if(!area){area=el('section','',document.querySelector('header'));area.id='owner-responsibility-banner';area.setAttribute('role','status');}
    area.replaceChildren();area.hidden=!staffPage();if(area.hidden)return;
    if(!responsibility?.ready()){el('strong','担当情報を確認できません。作業ボタンを一時停止しています。',area);const b=el('button','担当情報を再確認',area);b.onclick=async()=>{try{await responsibility.refresh(true);}catch{}await render();};return;}
    const items=currentState().items.filter(j=>responsibility.owned(j)),unique=[...new Map(items.map(j=>[j.productId,j])).values()];
    area.hidden=!unique.length;if(!unique.length)return;
    el('strong','以下の商品はオーナーが最後まで担当します',area);
    el('p','スタッフの価格変更・コメント・出品作業は不要です。セール終了後もスタッフ担当へは戻りません。',area);
    for(const j of unique)el('p',j.code+' ／ '+j.title,area);
  }
  function protectResponsibilityDetail(){
    if(!staffPage())return;
    const j=currentState().items.find(j=>j.id===selected);
    if(!responsibility?.ready()||j&&responsibility.owned(j)){
      identityBlockedSelection=true;const box=$('detail');box.replaceChildren();
      if(j)el('h2',j.code+' ／ '+j.title,box);
      el('strong',responsibility?.ready()?'オーナー担当です。この商品は作業不要です。':'担当情報を取得できるまで、商品操作を停止しています。',box);
    }
  }

  let recentSearch = null;
  let limitItem = null;
  function yahooLimitPanel(s, j, box) {
    const section = el('details', '', box);
    section.open = limitItem === j.id;
    el('summary', 'Yahoo!フリマの出品上限に達した場合', section);
    const released = s.items.find((k) => k.capacityReleasedFor === j.id);
    if (released) {
      el('p', released.code + ' の' + (released.capacityRemoval === 'deleted' ? '削除' : '公開停止') + 'を記録済みです。空き枠を確認して ' + j.code + ' を出品してください。', section);
      return;
    }
    let basis;
    try {basis = N.yahooCapacityPrice(s, j, Date.now());} catch (e) {el('p', e.message, section);return;}
    el('p', '判定：Shopsセール前価格 ' + basis.toLocaleString() + '円', section);
    if (basis <= N.YAHOO_SKIP_PRICE) {
      el('p', 'Shopsセール前価格が1万円以下のため、今回は出品上限でスキップします。', section);
      button('出品上限でスキップ', async () => {
        await apply({ op: 'capacity_skip', flowVersion: 31, itemId: j.id, confirmed: true });
        selected = null;limitItem = null;taskFilter = 'all';
        msg = j.code + ' は出品上限でスキップしました。';
      }, section);
      return;
    }
    el('p', '出品する場合は、下の候補から1件だけ削除または公開停止して枠を空けてください。今回は出品しない場合は、上のスキップボタンで次へ進めます。', section);
    const candidates = N.yahooCapacityCandidates(s, j);
    if (!candidates.length) {
      el('p', 'この担当の取得記録に候補がありません。Yahoo!フリマの販売中商品を確認し、対象商品の作業画面に拡張の取得結果を貼り付けると候補に反映されます。', section);
      return;
    }
    el('p', 'Yahoo!フリマへの出品日が古い順です。管理番号・現在もいいね0件・商談や取り置きなしを商品ページで確認してください。', section);
    for (const { item, capture } of candidates) {
      const row = el('div', '', section);
      link(item.code + ' ／ ' + item.title, capture.url, row);
      el('small', '出品日 ' + displayDate(capture.listedAt) + ' ／ いいね0件（取得 ' + displayDate(capture.capturedAt) + '）', row);
      for (const [op, label] of [['capacity_delete', '削除'], ['capacity_pause', '公開停止']]) {
        button(label + '済みを記録', async () => {
          if (!confirm(item.code + '：管理番号・いいね0件・商談や取り置きなしを確認し、Yahoo!フリマで' + label + 'しましたか？')) return;
          await apply({ op, flowVersion: 31, itemId: item.id, incomingId: j.id, url: capture.url, confirmed: true });
          selected = j.id;limitItem = j.id;msg = label + 'を記録しました。空いた枠で ' + j.code + ' を出品してください。';
        }, row);
      }
    }
  }
  function stockCheckLines(rows) {
    const labels = { missing: '商品ページなし（検索で確認）', selling: '販売中の出品あり', sold: '売却済みページあり', unknown: '確認できず' };
    return rows.flatMap((r) => [P[r.platform] + '：' + labels[r.state], ...(r.url ? ['商品URL：' + r.url] : []), ...(r.note ? ['補足：' + r.note] : [])]);
  }
  function stockCheckPanel(s, box) {
    const pending = data.pendingStockCheck,j = s.items.find((k) => k.id === pending.itemId);
    if (!j) throw Error('確認する商品が見つかりません');
    el('h2', j.code + ' ／ 他販路を確認', box);
    el('p', j.title, box);
    link('Shopsの商品管理画面を開く', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(j.productId), box);
    el('p', 'Shopsの数量0を確認したら、下の3販路も確認してください。商品ページが見つからない場合も、売却済みとは分けて記録します。', box);
    const forms = [],searches = { mercari: 'https://jp.mercari.com/search?keyword=', rakuma: 'https://fril.jp/search/', yahoo_flea: 'https://paypayfleamarket.yahoo.co.jp/search/' };
    for (const platform of Object.keys(P)) {
      const row = el('div', '', box);row.style.cssText = 'border-top:1px solid #526579;padding:10px 0';
      el('strong', P[platform], row);
      const lane = s.items.find((k) => k.productId === j.productId && k.platform === platform),observed = lane && s.observations?.[lane.id];
      const known = lane?.url || observed?.url || '';
      const links = el('div', '', row);links.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin:6px 0';
      if (known && N.urlOK(known, platform)) link('登録ページ', known, links);
      link('管理番号で検索', searches[platform] + encodeURIComponent(j.code), links);
      link('商品名で検索', searches[platform] + encodeURIComponent(j.title.slice(0, 40)), links);
      const state = select(P[platform] + 'の確認結果', [['', '選んでください'], ['missing', '商品ページなし（検索で確認）'], ['selling', '販売中の出品あり'], ['sold', '売却済みページあり'], ['unknown', '確認できず']], row);
      const url = input(P[platform] + 'の確認URL', 'url', row);url.value = known;
      const note = input(P[platform] + 'の確認補足', 'text', row);note.maxLength = 300;
      forms.push({ platform, state, url, note });
      state.onchange = () => {url.parentElement.hidden = !['selling', 'sold', 'unknown'].includes(state.value);note.parentElement.hidden = state.value !== 'unknown';};state.onchange();
    }
    const warning = el('p', '', box);warning.style.cssText = 'color:#ffcf78;font-weight:bold';
    const read = () => forms.map((f) => ({ platform: f.platform, state: f.state.value, url: ['selling', 'sold', 'unknown'].includes(f.state.value) ? f.url.value.trim() : '', note: f.state.value === 'unknown' ? f.note.value.trim() : '' }));
    const record = button(data.file.assignee === 'OWNER' ? '確認結果を記録' : '確認結果を記録して次へ', async () => {
      const checks = N.stockChecks(read());
      await apply({ op: pending.op, itemId: j.id, flowVersion: 30, saleState: 'shops_empty', reason: 'Shops在庫なし', confirmed: true, identityConfirmed: true, stockChecks: checks });
      selected = null;reviewing = null;taskFilter = 'all';
    }, box, true);
    const update = () => {const rows = read();try {N.stockChecks(rows);record.disabled = fault;} catch {record.disabled = true;}
      warning.textContent = rows.some((r) => r.state === 'selling' || r.state === 'unknown') ? '販売中・確認できない販路はオーナーへ確認を依頼します。商品の削除や価格変更はしないでください。' : '';
    };
    box.addEventListener('change', update);box.addEventListener('input', update);update();
    button('作業へ戻る', async () => {await save({ ...data, pendingStockCheck: null, draft: null });selected = j.id;}, box);
  }
  function manualAddedIds(file) {const ids = new Set();for (let f = file; f?.carry; f = f.carry.file) {const prior = new Set(f.carry.file.items.map((j) => j.id));const added = f.items.filter((j) => !prior.has(j.id));if (added.length === 3 && new Set(added.map((j) => j.productId)).size === 1 && added.every((j) => j.historyRef === 'owner-manual-shops')) for (const j of added) ids.add(j.id);}return ids;}
  const updateText='更新があります。新しい作業は始めず、一時保存して再読み込みしてください。';
  // Small, per-operation checkpoint. It precedes the clipboard write, never
  // contributes to payroll and is cleared only after read-back or explicit reset.
  const progressPrefix=()=>['ry132-work-v1',KEY,data.file.receiptId,''].join('|');
  const progressKey=j=>progressPrefix()+j.id;
  let liveCopy=null;
  function pendingWork(j){
    if(!data||!j)return null;
    let raw;
    try{raw=localStorage.getItem(progressKey(j));if(!raw)return null;
      const w=JSON.parse(raw);
      if(!w?.info||w.info.itemId!==j.id||w.receipt!==data.file.receiptId)throw Error();
      if(j.lastCompleted?.id===j.lastEventId&&j.lastCompleted?.id!==w.info.planId&&
        Date.parse(j.lastCompleted?.at)>=Date.parse(w.info.startedAt))return null;
      return w;
    }catch{return {invalid:true};}
  }
  function writeProgress(j,w){
    const key=progressKey(j),raw=JSON.stringify(w);
    try{localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error();}
    catch{throw Error('中断用の保存に失敗しました。コピーせずに停止しました。保存容量を確認してください。');}
  }
  function removeWork(j,w){
    if(!w||w.invalid)return;
    try{const key=progressKey(j);if(localStorage.getItem(key)===JSON.stringify(w))localStorage.removeItem(key);}catch{}
    liveCopy=null;
  }
  function beforeClipboard(j,text,b){
    if(!['price','sale','list','active'].includes(j.stage))return;
    const now=Date.now(),s=currentState(),prior=pendingWork(j);
    if(prior&&(prior.invalid||prior.nonce!==liveCopy&&prior.nonce!==b.dataset.resumeCopy))throw Error('作業を再開する前に商品ページを確認してください。');
    const amount=/^\d+$/.test(text),kind=amount?'amount':j.stage==='list'?'listing':'comment';
    if(prior?.partial===kind)throw Error('この作業は実施済みです。繰り返さないでください。');
    const w=prior||{receipt:data.file.receiptId,nonce:crypto.randomUUID(),version:N.release,info:N.startWork(s,j,now,data.file,data.events),amount:false,comment:false};
    if(!w.info)throw Error('作業予定が変わりました。もう一度確認してください。');
    if(prior)N.checkWork(s,j,w.info,now);
    if(amount&&Number(text)!==w.info.target)throw Error('対象金額が一致しません。');
    w[kind]=true;writeProgress(j,w);liveCopy=w.nonce;
  }
  function openWorkList(rows){
    const ids=new Set();
    try{const prefix=progressPrefix();for(const key of Object.keys(localStorage)){
      if(!key.startsWith(prefix))continue;
      const j=rows.find(x=>x.id===key.slice(prefix.length));
      if(j&&['price','sale','list','active'].includes(j.stage)&&!['identity_check','owner_pinpoint','sold_elsewhere'].includes(j.task)&&pendingWork(j))ids.add(j.id);
    }}catch{}
    if(ids.size)button('中断した作業を確認（'+ids.size+'件）',()=>{
      taskFilter='all';selected=ids.values().next().value;editing=reviewing=null;
    },$('nav'));
    return ids;
  }
  function progressPanel(s,j,box){
    if(!['price','sale','list','active'].includes(j.stage)||['identity_check','owner_pinpoint','sold_elsewhere'].includes(j.task)||j.identityRetired)return false;
    const w=pendingWork(j);if(!w)return false;
    const a=w.info,now=Date.now(),task=a?.task;
    const safe=fn=>{try{fn();return true;}catch(e){el('p',e.message,box).className='notice';return false;}};
    el('h3','中断した作業を確認',box).dataset.recovering='1';
    const afterReply=j.replyPriority&&j.replyInstruction&&!j.replyWaiting;
    if(afterReply)el('p','オーナーの指示：'+j.replyInstruction,box);
    const cleared=afterReply?'保留理由が解消し、商品が販売中で商談がないことを確認してください。\n':'';
    el('p','再変更・再投稿の前に、商品ページで実際の状態を確認してください。コピーだけなら未実施です。',box).className='notice';
    productPageLink(j,box,'商品ページを確認 ↗');
    const hold=()=>{
      const reason='中断作業の確認依頼。'+(w.partial==='comment'?'コメント投稿のみ確認。':w.partial==='amount'?'価格変更のみ確認。':'実施状況・金額・商談の確認が必要。')+'追加の変更はしていません。';
      let proof;
      if(!N.identityPageURL(j.url,j.platform))proof=reportPageForm(box,j);
      button('不明・金額違い・商談中は保留してオーナーへ',async()=>{
        const evidence=proof?proof():{status:'page',url:j.url};
        await apply({op:'hold',itemId:j.id,saleState:'owner_reply_wait',reason,url:evidence.url||'',pageEvidence:evidence});
      },box);
    };
    if(w.invalid||!safe(()=>N.checkWork(s,j,a,now))){hold();return true;}
    const fmt=v=>Number.isInteger(v)?v.toLocaleString('ja-JP')+'円':'';
    const priceText=(a.before&&task!=='announce'?fmt(a.before)+' → ':'')+fmt(a.target);
    const label={price:'価格変更',sale:'セール開始',restore:'価格復帰・コメント削除',list:'新規出品',announce:'告知コメント'}[task];
    el('strong',label+'　'+priceText,box);
    if(a.endAt)el('p','確認するセール期限　'+SaleTiming.endInfo(a.endAt).label,box);
    const matches=()=>{const latest=pendingWork(j);if(w.nonce!==latest?.nonce||w.partial!==latest?.partial||DB.getItem(KEY)!==storedRaw||syncingCsv)throw Error('保存内容が変わりました。再読み込みしてください。');};
    let valid=true;
    try{
      if(N.date(Date.parse(a.startedAt))!==N.date(now)||j.task!==task)valid=false;
      if(j.stage==='price'&&j.priceAlignKind)N.validateAlignment(s,j,now);
      if(currentComparison(s,j)?.changed)valid=false;
      if(j.ownerNext)N.validateOwnerNext(s,j,now,data.file);
    }catch{valid=false;}
    if(!valid)el('p','日付または比較条件が変わりました。以前の指示で新しい変更はしないでください。',box).className='notice';
    if(!w.partial)button('未実施・最新条件でやり直す',async()=>{
      matches();if(window.ryNormalUpdateRequired)throw Error(updateText);
      if(!confirm(cleared+'価格変更・投稿・削除・出品をしていないことを商品ページで確認しましたか？'))return;
      const plan=(task==='list'||(j.platform==='rakuma'||j.priceAlignKind)&&['price','sale'].includes(task))&&j.task===task&&N.date(Date.parse(a.startedAt))===N.date(Date.now())?
        (()=>{try{return currentComparison(s,j);}catch{return null;}})():null;
      if(plan?.changed&&!plan.thresholdChanged){
        const {id,at,manualMercari,...event}=plan.prior;
        if(plan.manual)event.manualMercari=plan.manual;
        await apply(event);
      }else if(!valid&&['sale','price','list'].includes(task)&&!j.ownerNext)editing=j.id;
      removeWork(j,w);remember(j,null);
    },box);
    const two=task==='sale'||task==='restore';
    if(two){
      const partial=kind=>async()=>{
        matches();if(!confirm(cleared+(kind==='amount'?'価格変更':task==='restore'?'コメント削除':'コメント投稿')+'だけが済んでいますか？'))return;
        writeProgress(j,{...w,partial:kind});
      };
      if(!w.partial){
        button(task==='restore'?'コメント削除のみ済み':'コメント投稿のみ済み',partial('comment'),box);
        button('価格変更のみ済み',partial('amount'),box);
      }else{
        el('p',w.partial==='amount'?'価格は変更済みです。もう一度変更しないでください。':'コメントの作業は済んでいます。繰り返さないでください。',box);
        if(!valid||window.ryNormalUpdateRequired)el('p','未完了の作業は進めず、下の保留ボタンでオーナーへ。',box).className='notice';
        else if(w.partial==='amount'&&task==='restore')el('p','自分のセールコメントだけを削除してください。',box);
        else{
          const amount=w.partial==='comment';
          const b=copy(amount?String(a.target):commentText(j,'sale'),box,amount?'残りの金額をコピー':'残りの開始コメントをコピー',null);
          b.dataset.resumeCopy=w.nonce;
        }
      }
    }
    const done=el('details','',box);el('summary',two?'両方実施済み・記録だけ行う':'実施済み・記録だけ行う',done);
    el('p','管理番号・販売中・商談なし'+(two||task==='announce'?'・コメントの状態と期限':'')+'を確認してください。',done);
    const url=task==='list'||!j.url?input('実施した商品ページのURL','url',done):null;
    const actual=input('商品ページの実際の表示価格','number',done);
    button('実施内容を確認して記録',async()=>{
      matches();
      if(Number(actual.value)!==a.target)throw Error('表示価格が一致しません。変更を繰り返さず保留してください。');
      if(!confirm(j.code+'／'+P[j.platform]+'　'+label+' '+fmt(a.target)+(a.endAt?'（'+SaleTiming.endInfo(a.endAt).label+'）':'')+'\n商品・販売中・商談なしと、必要な作業がすべて完了したことを確認しましたか？'))return;
      const {basis,...doneFrom}=a;
      const op=task==='announce'||task==='restore'?task:'execute';
      await apply({op,itemId:j.id,doneFrom,confirmed:true,identityConfirmed:true,conflict:false,saleState:'selling',
        currentPrice:Number(actual.value),...(op!=='announce'?{price:a.target}:{}),commentsConfirmed:true,url:url?url.value.trim():j.url});
    },done);
    hold();return true;
  }
  function pendingKey(j){
    if(!j||!data||!['price','sale','list','active'].includes(j.stage))return '';
    return ['ry132-in-flight',KEY,data.file.receiptId,j.id,j.stage,j.lastEventId,j.planAt,j.endAt,j.target].join('|');
  }
  const remembered=new Map();
  function remember(j,value){
    const key=pendingKey(j);if(!key)return;
    if(value)remembered.set(key,value);else remembered.delete(key);
    try{if(value)sessionStorage.setItem(key,value);else sessionStorage.removeItem(key);}catch{}
  }
  function interrupted(j){
    const key=pendingKey(j);if(!key)return false;
    let mark=remembered.get(key);try{mark=mark||sessionStorage.getItem(key);}catch{}
    return !!mark&&mark!==N.release;
  }
  function guardPanel(){
    const box=$('detail');if(!data||!box)return;
    const j=currentState().items.find(k=>k.id===selected);
    if(!j||!box.querySelector('[data-copy-step]'))return;
    if(window.ryNormalUpdateRequired)remember(j,'pending');
    if(!window.ryNormalUpdateRequired&&(!interrupted(j)||box.querySelector('[data-resume-copy]')))return;
    for(const b of box.querySelectorAll('[data-copy-step]'))b.disabled=true;
    for(const p of box.querySelectorAll('[data-work-preview]'))p.hidden=true;
    if(box.querySelector('[data-update-check]'))return;
    const panel=el('div','',box);panel.dataset.updateCheck='1';panel.className='notice';
    box.prepend(panel);
    el('strong','商品ページを確認してください。作業済みなら、再度変更・投稿せず下の実施記録だけを行います。',panel);
    if(window.ryNormalUpdateRequired)el('p',updateText,panel);
    else button('未実施を確認して作業を再開',()=>{if(!window.ryNormalUpdateRequired)remember(j,null);},panel);
  }
  window.addEventListener('ry-normal-update',guardPanel);
  function checkCopy(b,key){
    if(window.ryNormalUpdateRequired)throw Error(updateText);
    const s=currentState(),j=s?.items.find(k=>k.id===selected);
    if(fault||!j||!b.isConnected||key!==pendingKey(j)||DB.getItem(KEY)!==storedRaw||syncingCsv)throw Error('表示内容が変わりました。最新の画面で確認してください。');
    if(interrupted(j)&&!b.dataset.resumeCopy)throw Error('商品ページで実施済みか確認してください。');
    if(['price','sale','list','active'].includes(j.stage)){
      const pending=pendingWork(j);
      if(pending&&(pending.invalid||pending.nonce!==liveCopy&&pending.nonce!==b.dataset.resumeCopy))throw Error('この商品の実施状況を先に確認してください。');
    }
    if(currentComparison(s,j)?.changed)throw Error('比較条件が変わりました。古い金額・コメントは使用しないでください。');
    return j;
  }
  function confirmCompleted(e,j){
    const detail=j.stage==='list'?'新規出品（'+Number(e.price).toLocaleString()+'円）':e.op==='announce'?'終了案内の投稿':e.op==='restore'?'終了処理（価格とセールコメントの確認）':
      Number(e.price).toLocaleString()+'円への変更'+(j.stage==='sale'?'と開始コメントの投稿':'');
    return confirm(j.code+' の商品ページで、'+detail+'が済んでいますか？\n完了している場合だけ、再実施せず記録します。');
  }
  function currentComparison(s,j){
    return N.currentPlan(s,j,Date.now(),data.file,data.events);
  }
  // Work only on open instructions for this product. A copy checkpoint
  // takes priority over a new price, including a checkpoint in another tab.
  function revisedEvents(file,events,source,now){
    if(!source||!['inspect','old_sale_next','execute','restore','correct','adopt','owner_resolve','owner_choice','correct_status'].includes(source.op))return events;
    const original=currentState(),item=original.items.find(x=>x.id===source.itemId);
    if(!item)return events;
    const linked=original.items.filter(x=>x.productId===item.productId&&x.code===item.code&&x.id!==item.id&&
      ['rakuma','yahoo_flea'].includes(x.platform)&&['price','sale'].includes(x.stage)&&!x.ownerNext&&!x.restartSale);
    for(const row of linked){
      if(pendingWork(row)||interrupted(row)||window.ryNormalUpdateRequired||staffPage()&&responsibility?.owned(row))continue;
      try{
        const s=N.replay(file,events),j=s.items.find(x=>x.id===row.id);
        if(j?.lastEventId!==row.lastEventId||j.stage!==row.stage||N.date(Date.parse(j.planAt))!==N.date(now))continue;
        const next=N.revisePlan(N.currentPlan(s,j,now,file,events),j,now);
        if(next)events=N.append(file,events,next,now);
      }catch{
        // No valid comparison: keep the original input. The copy and
        // execution gates will still reject it until the source is fixed.
      }
    }
    return events;
  }
  function reviewRakumaPlan(s,j,box){
    let plan;
    try{plan=currentComparison(s,j);}
    catch(e){el('p',e.message,box).className='notice';return true;}
    if(!plan?.changed)return false;
    const sale=j.stage==='sale';
    const old=plan.was.toLocaleString(),latest=plan.normal.toLocaleString();
    el('h3','比較条件が変わりました',box);
    el('p',plan.listing?(plan.skip?'Shopsのセール前価格が1万円以下になりました。新規出品は見送ります。':'Shopsの価格が変わりました。以前の出品価格では作業を始めないでください。'):'判定時の基準 '+old+'円 ／ 最新 '+latest+'円。以前の金額では作業を始めないでください。',box).className='notice';
    if(plan.thresholdChanged)el('p','いいねの判定基準が変わりました。「入力に戻る」で件数を選び直してください。',box);
    else button(plan.skip?'未実施・新規出品をスキップして次へ':'未実施・最新条件で再判定',async()=>{
      const {id,at,manualMercari,...event}=plan.prior;
      if(plan.manual)event.manualMercari=plan.manual;
      await apply(event);editing=null;taskFilter='all';
      if(currentState().items.find(k=>k.id===j.id)?.rakumaSkip)selected=null;
    },box);
    const details=el('details','',box);el('summary','すでに販売サイトで実施した場合',details);
    el('p','商品ページで管理番号・販売中・商談なし'+(sale?'・開始コメント投稿済み':'')+'を確認してください。変更・投稿を繰り返さないでください。',details);
    const listed=plan.listing?input('実際に新規出品した商品URL','url',details):null;
    const field=input('実施後の表示価格','number',details);
    button('実施済みの内容だけ記録',async()=>{
      if(Number(field.value)!==j.target)throw Error('以前の予定価格と一致しません。再変更せず保留してください。');
      let receipt={};
      if(j.priceAlignKind||plan.listing){
        if(listed&&!N.identityPageURL(listed.value.trim(),j.platform))throw Error('新規出品した商品のURLを確認してください。');
        const {basis,...doneFrom}=N.startWork(s,j,Date.parse(plan.prior.at),data.file,data.events);
        receipt=listed?{doneFrom,url:listed.value.trim()}:{doneFrom};
      }
      await apply({op:'execute',...receipt,itemId:j.id,price:j.target,currentPrice:Number(field.value),targetEventId:plan.prior.id,confirmed:true,commentsConfirmed:true,identityConfirmed:true,saleState:'selling',conflict:false});
    },details);
    return true;
  }
  let storedRaw = DB.getItem(KEY);async function save(x) {if (DB.getItem(KEY) !== storedRaw) {fault = true;throw Error('別の画面で保存されました。再読込してください');}data = await DB.persist(N, KEY, x, storedRaw);storedRaw = DB.getItem(KEY);}function dirty() {return !!data && data.saved !== JSON.stringify(data.events);}function csvReady() {const c = data ? currentState().csv : null;return !!c && data.csvWorkDay === N.date(Date.now()) && N.date(Date.parse(c.at)) === N.date(Date.now());}async function apply(e) {await staffGate([e.itemId,e.incomingId].filter(Boolean));
    const finished=['execute','restore','announce'].includes(e.op);
    const priorItem=finished?currentState().items.find(k=>k.id===e.itemId):null;
    const checkpoint=priorItem&&pendingWork(priorItem);
    if(finished&&checkpoint&&!e.doneFrom&&(checkpoint.invalid||checkpoint.nonce!==liveCopy))
      throw Error('先に中断中の商品の実施状況を確認してください。');
    if(window.ryNormalUpdateRequired&&!finished&&!['correct','correct_status','undo_report','sold','hold','reply_report'].includes(e.op))throw Error(updateText);
    if(finished){
     if(!priorItem||selected!==e.itemId||syncingCsv)throw Error('処理中です。最新の表示を確認してください。');
     if((!e.doneFrom||e.targetEventId)&&(window.ryNormalUpdateRequired||interrupted(priorItem)||e.targetEventId)&&!confirmCompleted(e,priorItem))throw Error('実施記録は保存していません。再変更・再投稿の前に商品ページを確認してください。');
    }if (!['csv', 'correct_status', 'undo_report'].includes(e.op) && !csvReady()) throw Error('本日の最新Shops CSVを読み込んでから作業してください');if (e.saleState === 'shops_empty' && !e.stockChecks) {await save({ ...data, pendingStockCheck: { itemId: e.itemId, op: e.op }, draft: null });selected = e.itemId;msg = '他販路も確認してから記録してください。';return;}if (e.saleState === 'shops_empty') {N.stockChecks(e.stockChecks);e = { ...e, flowVersion: 30 };const state = currentState(),item = state.items.find((k) => k.id === e.itemId),c = state.csv?.catalog.find((c) => c.shopItemId === item.productId);if (!confirm(item.code + '：Shopsの商品管理画面で数量0を確認しましたか？\nCSVの在庫：' + (c?.stock ?? '未取得') + '\n3販路の確認結果とともに記録し、この商品のスタッフ作業を終了します。\n1つの販路で商品が見つからないだけなら、キャンセルして「商品が見つからない」を選んでください。')) throw Error('在庫なしの記録は行っていません。');}if (e.op === 'hold' && e.saleState !== 'shops_empty') {
      const state = currentState(),j = state.items.find((k) => k.id === e.itemId);
      const missing = $('detail').querySelector('[data-report-missing]:checked'),why = $('detail').querySelector('[data-report-missing-reason]');
      const main = $('detail').querySelector('[aria-label="商品URL（必須）"]');
      const v = e.pageEvidence || (missing ? { status: 'missing', searched: true, reason: why?.value.trim() || '' } : { status: 'page', url: e.url || main?.value.trim() || j.url || '' });
      N.identityPageEvidence(v, j);e = { ...e, pageEvidence: v, url: v.status === 'page' ? v.url : '' };
    }
    e = { ...e, flowVersion: (e.op==='owner_resolve'&&e.decision||e.op==='owner_choice'&&currentState().items.find(k=>k.id===e.itemId)?.pinpointKey)?43:e.op === 'listing_skip' ? (e.saleState === 'listing_skip' ? 36 : 35) : e.saleState === 'listing_deleted' ? 34 : e.op === 'announce' && e.flowVersion === 33 ? 33 : ['inspect','execute'].includes(e.op) ? (e.manualMercari || e.op==='execute' && currentState().items.find(k=>k.id===e.itemId)?.priceAlignManual ? 40 : 39) : 38 };if(!e.doneFrom&&e.op==='announce'&&Date.now()>=Date.parse(currentState().items.find(k=>k.id===e.itemId)?.endAt))throw Error('セールが終了しました。終了処理に進んでください。');const late = $('detail').querySelector('[data-late-url]');if (late && ['execute', 'announce', 'restore'].includes(e.op) && late.value.trim()) e = { ...e, url: late.value.trim() };const workTime=Date.now();
    if(['inspect','execute','old_sale_next'].includes(e.op))e=N.workEvent(e,currentState().items.find(k=>k.id===e.itemId),workTime);
    const written=N.append(data.file,data.events,e,workTime);
    await save({ ...data, events:revisedEvents(data.file,written,e,workTime), draft: null, submitted: false, ...(e.saleState === 'shops_empty' ? { pendingStockCheck: null } : {}), ...(['sold', 'hold'].includes(e.op) && e.saleState !== 'listing_deleted' ? { pendingSoldReport: e.saleState === 'customer_pending' ? soldReport(e.itemId, e.op, e.reason, e.url, e.saleState, e.stockChecks, e.pageEvidence) : null } : {}) });if(finished){remember(priorItem,null);removeWork(priorItem,checkpoint);}editing = null;if (['execute', 'announce', 'restore', 'sold', 'hold', 'adopt', 'reincarnating'].includes(e.op)) {const completed = currentState().items.find((j) => j.id === e.itemId);if (completed?.url) document.dispatchEvent(new CustomEvent('ry132-work-complete', { detail: { url: completed.url } }));}if (['execute', 'announce', 'restore', 'sold', 'hold', 'adopt', 'reincarnating'].includes(e.op) || ['inspect','old_sale_next'].includes(e.op) && (currentState().items.find((j) => j.id === e.itemId)?.stage === 'unlisted'||currentState().items.find((j) => j.id === e.itemId)?.priceAlignMaintain)) {selected = null;$('list').scrollTop = 0;}if (e.saleState === 'owner_reply_wait') selected = e.itemId;
    if(e.op==='reply_resume'){taskFilter='all';selected=e.itemId;reviewing=null;}
    msg = ['inspect','old_sale_next'].includes(e.op)&&currentState().items.find(j=>j.id===e.itemId)?.priceAlignMaintain?'価格を維持して記録しました。今回は価格変更不要です。次の商品へ進んでください。':e.op === 'restore' && currentState().items.find(j=>j.id===e.itemId)?.platform !== 'yahoo_flea' ? 'セール終了を保存しました。今日の作業は完了です。次の商品へ進んでください。' : e.op === 'sold' || e.saleState === 'listing_deleted' || e.saleState === 'shops_empty' && e.stockChecks?.every(r=>['missing','sold'].includes(r.state)) ? '記録して保存しました。個別報告は不要です。次の商品へ進んでください。間違えた場合は「直前の記録を取り消して戻る」。' : '端末保存・読み戻し済み。終了時に結果JSONを提出してください。';}
  try {const raw = DB.getItem(KEY);if (raw) {data = JSON.parse(raw);N.instruction(data.file);currentState();if (!worker && data.receivedAt) mode = 'owner';if (worker && data.file.assignee !== worker) throw Error('担当が違います');}} catch (e) {fault = true;msg = '保存データに問題があります。上書きを停止しました。';}

  if (worker === 'OWNER' && !owner && !fault && window.OwnerBundle) {try {const next = OwnerBundle.syncWork(JSON.parse(DB.getItem('ry_owner_results_v1') || '{}'), data);if (next && JSON.stringify(next) !== JSON.stringify(data)) {await save(next);msg = '入口で読み込んだ結果を作業画面へ反映しました。';}} catch (e) {msg = '入口の結果との照合：' + e.message;}}
  if (data && !fault && currentState().policyVersion !== 23) {await save({ ...data, events: N.append(data.file, data.events, { op: 'policy', flowVersion: 23 }, Date.now()), draft: null, submitted: false });}
  async function undoReport() {const u = currentState().reportUndo;if (!u) throw Error('取り消せる直前の報告がありません');await apply({ op: 'undo_report', itemId: u.itemId, targetEventId: u.eventId });await save({ ...data, pendingSoldReport: null });selected = u.itemId;taskFilter=filterFor(currentState().items.find(j=>j.id===u.itemId));editing = u.itemId;reviewing = null;ending = false;msg = '直前の記録を取り消しました。送信済みのChatwork報告があれば訂正してください。';}


  function renderExceptionReports(s, parent) {
    if (data.file.assignee === 'OWNER' || owner) return;
    const products = new Map();
    const add = (j, reason) => {let row=products.get(j.productId);if(!row){row={code:j.code,reasons:new Set()};products.set(j.productId,row);}row.reasons.add(reason);};
    for (const x of N.identityIssues(s)) {const j=s.items.find(k=>k.id===x.itemId);if(j&&!N.soldSource(s,j))add(j,x.reason);}
    for (const j of s.items) {
      if(j.stage!=='hold'||N.soldSource(s,j)||j.replyWaiting||j.reason?.startsWith('購入希望・値下げ依頼あり'))continue;
      if(j.reason==='Shops在庫なし'){
        if(!j.stockChecks)continue;
        for(const r of j.stockChecks)if(['selling','unknown'].includes(r.state))add(j,'Shops在庫なし／'+P[r.platform]+(r.state==='selling'?'は販売中。出品停止の確認が必要':'は状態を確認できず'));
      }else add(j,j.reason||'作業を保留しています');
    }
    if(!products.size)return;
    const text=['【要確認まとめ】担当：'+data.file.assignee+'さん',...Array.from(products.values(),r=>r.code+'：'+[...r.reasons].join('／')),'該当商品は作業を止めています。詳細は結果JSONに残しています。'].join('\n');
    const section=el('details','',parent);el('summary','要確認だけまとめて報告（'+products.size+'商品）'+(data.exceptionReportCopied===text?'・コピー済み':''),section);
    el('p','個別報告は不要です。未解決の分だけ、作業終了時にまとめて送ってください。同じ商品は1行です。',section);
    el('pre',text,section).style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font:inherit';
    button('要確認だけまとめてコピー',async()=>{await navigator.clipboard.writeText(text);await save({...data,exceptionReportCopied:text});msg='要確認の一覧をコピーしました。Chatworkでまとめて送信してください。';},section);
  }
  function soldReport(id, op = 'sold', reason = '', url = '', saleState = '', checks = null, pageEvidence = null) {
    const j = currentState().items.find((k) => k.id === id) || data.file.items.find((k) => k.id === id);
    if(!j)throw Error('商品の情報を確認できません');
    if(saleState==='customer_pending')return '【購入希望・値下げ依頼】'+j.code+'／'+P[j.platform]+'：お客様対応をお願いします。\n'+(url||j.url||'');
    if(saleState==='owner_reply_wait')return '【要確認】'+j.code+'／'+P[j.platform]+'：'+reason;
    if(op==='sold')return j.code+'／'+P[j.platform]+'：売却記録済み。個別報告不要。';
    return '【要確認】'+j.code+'：'+(reason||'状態の確認が必要です');
  }
  async function download() {const f = N.result(data.file, data.events, Date.now()),a = document.createElement('a'),url = URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: 'application/json' }));a.href = url;a.download = N.filename(f);a.click();setTimeout(() => URL.revokeObjectURL(url), 1000);await save({ ...data, attempted: JSON.stringify(data.events) });ending = true;msg = 'ダウンロードを開始しました。実ファイルの保存を確認してください。受領済みではありません。';}

  function offerRecovery(x, name, error) {recovery = RYImportRecovery.prepare(N, data, x, name, error, snapshot());throw Error(error);}
  function recoveryView() {
    $('tools').replaceChildren();$('list').replaceChildren();$('nav').replaceChildren();$('detail').replaceChildren();$('message').textContent = msg;document.querySelector('footer').hidden = true;
    const r = recovery,box = $('detail');el('h2', '追加JSONの引き継ぎを復旧する', box);
    el('p', r.error, box);el('p', '担当：' + r.incoming.assignee + ' ／ ' + new Set(r.incoming.items.map((j) => j.productId)).size + '商品。今回読み込んだファイル：' + r.name, box);
    el('p', '現在の記録はまだ変更していません。バックアップをいつものDriveフォルダへ提出してから復元してください。配布後に増えた記録は照合して引き継ぎます。', box);
    button('① 現在の記録とエラーをバックアップ保存', () => {
      if (DB.getItem(KEY) !== storedRaw) throw Error('別画面で記録が変わりました。再読み込みしてください');
      const b = RYImportRecovery.backup(N, r, data),url = URL.createObjectURL(new Blob([JSON.stringify(b.value, null, 2)], { type: 'application/json' })),a = document.createElement('a');a.href = url;a.download = b.name;a.click();setTimeout(() => URL.revokeObjectURL(url), 1000);
      r.downloaded = true;r.uploaded = false;r.backupName = b.name;msg = 'バックアップのダウンロードを開始しました。保存できたファイルをDriveに入れてください。';
    }, box);
    link('② いつもの結果JSONのDriveフォルダを開く ↗', 'https://drive.google.com/drive/folders/1JHkLM9rVcMcGPOWTCHLZABur7hxcEN0K', box);
    if (r.backupName) el('p', '提出するファイル：' + r.backupName, box);
    const confirmed = input('バックアップファイルの保存を確認し、Driveに入れました', 'checkbox', box);confirmed.checked = r.uploaded;confirmed.disabled = !r.downloaded;
    const go = button('③ 今回読み込んだJSONから復元する', async () => {
      const next = RYImportRecovery.restore(N, r, data);await save(next);
      recovery = null;pendingCsv = null;pendingSharedCsv = null;restoreDraft = null;selected = null;editing = null;reviewing = null;ending = false;taskFilter = 'all';mode = owner ? 'owner' : 'staff';
      msg = '復元・保存・読み戻しを確認しました。CSVを確認して作業を再開してください。';await syncSharedCsv();
    }, box, !r.downloaded || !r.uploaded);
    confirmed.onchange = () => {r.uploaded = confirmed.checked;go.disabled = !r.downloaded || !r.uploaded || fault;};
    button('復元せず、元の作業に戻る', () => {recovery = null;msg = '復元を中止しました。元の記録は変更していません。';}, box);
  }

  async function acceptStaffBatch(x){
    if(window.ryNormalUpdateRequired)throw Error(updateText);
    const modern=x.format==='ry-staff-pin-v3',self=modern&&!owner&&worker==='OWNER';
    if(!data||(!staffPage()&&!self)||worker!==x.assignee||data.file.assignee!==worker||x.receiptId!==data.file.receiptId)
      throw Error('ご本人の作業画面で、現在の作業データに同じ担当・受付の追加JSONを読み込んでください。初期化は不要です。');
    const {checksum,...payload}=x;
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!==checksum)
      throw Error('配布された内容と一致しません。元の追加JSONをそのまま選んでください。');
    const s=currentState();
    const second=x.format==='ry-staff-pin-v2';
    if(second&&!s.staffBatch)throw Error('先に第1弾の年末ピンポイント30件を読み込んでください。30件を終える前でも追加できます。');
    if(modern){
      if(s.staffImports?.some(r=>r.batchId===x.batchId)){
        let record;
        for(let d=data;d&&!record;d=d.file.carry)record=d.events.find(e=>e.op==='staff_batch'&&e.batch?.batchId===x.batchId);
        if(!record||JSON.stringify(record.batch)!==JSON.stringify(payload))throw Error('同じ追加番号で内容が異なります。元の作業を保持しました。');
        msg='取込済みです。作業は重複しません。';return;
      }
      if(!Array.isArray(x.items)||!x.items.length)throw Error('追加する商品がありません');
    }else if(s.staffBatch&&(!second||s.staffBatch.second)){msg='取込済みです。作業は重複しません。';return;}
    if(data.events.length<x.baseLength)throw Error('提出した履歴がこの端末にありません。元の作業端末で最新の結果JSONを確認してください。');
    if(data.pendingSoldReport||data.pendingStockCheck||s.items.some(j=>['price','sale','list','active'].includes(j.stage)&&pendingWork(j)))
      throw Error('コピー途中の記録または未完了の報告があります。実施状況を確認してから追加JSONを読み込んでください。');
    if(pendingCsv)throw Error('先にCSVの取り込みを完了してください。');
    const before=data;
    if(self){
      await responsibility.prepare(x.items);await responsibility.refresh(true);
      if(!x.items.every(p=>responsibility.owned(p)))throw Error('オーナー担当への反映を確認できません。追加を中止しました。');
      const same=(p,j)=>p.code===j.code||p.productId===(j.productId||j.shopProductId)||p.url===j.url;
      const dailyRaw=DB.getItem(OwnerDaily.KEY);
      const queue=dailyRaw?OwnerDaily.queue(JSON.parse(dailyRaw)):[];
      if(queue.some(r=>!r.completed&&x.items.some(p=>same(p,r.c))))throw Error('ピンポイント候補に同じ商品があります。追加を中止しました。');
      const records=window.RY132OwnerWork.context().records;
      if(records.some(r=>r.role!=='OWNER'&&r.items.some(j=>x.items.some(p=>same(p,j)))))
        throw Error('スタッフの履歴と重なります。担当と実施状況を確認してください。');
    }else await responsibility.assertStaff(x.items);
    if(data!==before||window.ryNormalUpdateRequired||currentState()!==s||data.pendingSoldReport||data.pendingStockCheck||pendingCsv||
       s.items.some(j=>['price','sale','list','active'].includes(j.stage)&&pendingWork(j)))throw Error('作業データを再確認してください。');
    const {events,state:next}=N.appendWithState(data.file,data.events,{op:'staff_batch',flowVersion:modern?45:44,batch:payload},Date.now());
    const last=next.staffImports?.at(-1);
    const editingForm=editing||JSON.stringify(fields())!==formBaseline||data.draft&&data.draft.selected===selected;
    const draft=editingForm?{...snapshot(),events}:null;
    if(draft&&selected&&JSON.stringify(s.items.find(j=>j.id===selected))!==JSON.stringify(next.items.find(j=>j.id===selected)))
      throw Error('入力中の商品に追加の指示があります。入力を終えてから再度読み込んでください。');
    await save({...data,events,submitted:false,draft});
    if(draft)restoreDraft=draft;
    else{selected=editing=reviewing=null;taskFilter='all';ending=false;}
    msg=modern?'ピンポイントを'+last.accepted+'件追加しました。対象外 '+last.blocked.length+'件。過去の記録は保存されています。':'年末ピンポイントを読み込みました。過去の記録は保存されています。';
  }
  function load(kind) {const i = document.createElement('input');i.type = 'file';i.accept = kind === 'csv' ? '.csv' : '.json';i.onchange = async () => {try {const f = i.files[0];if (!f) return;recovery = null;if (kind === 'csv') {if (!data) throw Error('先に初回指示JSONを読み込んでください');const b = await f.arrayBuffer();let text = new TextDecoder('utf-8').decode(b);if (text.includes('\ufffd')) text = new TextDecoder('shift_jis').decode(b);const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b))).map((x) => x.toString(16).padStart(2, '0')).join('');pendingCsv = N.csvEvent(data.file, text, f.name, f.lastModified, hash, currentState().items);pendingSharedCsv = { text, name: f.name, modified: f.lastModified };msg = 'CSVを読みました。Driveで最新を選んだことを確認してください。';} else {const x = JSON.parse(await f.text());if(['ry-staff-pin-v1','ry-staff-pin-v2','ry-staff-pin-v3'].includes(x.format)){if(window.RY132Saving)throw Error('保存中です。完了後に追加してください。');window.RY132Saving=true;const prior=data;try{await acceptStaffBatch(x);}catch(err){msg=err.message;}finally{window.RY132Saving=false;}if(data===prior){$('message').textContent=msg;return;}await render();await syncSharedCsv();return;}else if (x.format === 'ry-identity-decision-v1') {await acceptIdentityDecision(x);await render();return;}if (x.type === 'instruction') {N.instruction(x);if (worker && x.assignee !== worker) throw Error('この画面は' + (worker === 'OWNER' ? 'オーナー' : worker + 'さん') + '用です。担当の違うJSONは読み込めません');if (f.name !== N.filename(x)) throw Error('ファイル名が受付番号と一致しません');for (let p = data?.file.carry?.file; p; p = p.carry?.file) {if (p.receiptId === x.receiptId) throw Error('終了した旧受付です。最新JSONを使用してください');}if (data?.past?.some((p) => p.file.receiptId === x.receiptId)) throw Error('終了した旧受付です。最新JSONを使用してください');if (data) {if (JSON.stringify(data.file) === JSON.stringify(x)) {msg = '同じ指示です。現在の記録を保持しました。';await render();return;}const states = currentState().items;const linked = x.carry && JSON.stringify(x.carry.file) === JSON.stringify(data.file) && JSON.stringify(x.carry.events) === JSON.stringify(data.events);if (x.carry && !linked) offerRecovery(x, f.name, '引継ぎ基準と現在の履歴が一致しません。バックアップを提出してから復元できます。');if (!((worker === 'OWNER' || owner) && linked) && (dirty() || !data.submitted || !linked && states.some((j) => !['owner', 'hold', 'sold', 'unlisted'].includes(j.stage)))) {if (x.carry) offerRecovery(x, f.name, '現在の作業結果の保存・提出が未確認です。バックアップを提出してから復元できます。');throw Error('現在の作業結果を保存・提出してから追加JSONを読み込んでください。オーナーは入口の「JSONを読み込む」をご利用ください');}}await save({ file: x, events: [], saved: null, attempted: null, submitted: false, past: data ? [...(data.past || []), { file: data.file, events: data.events }] : [] });mode = owner ? 'owner' : 'staff';msg = '担当商品と引き継ぎ履歴を読み込みました。最新CSVの確認後に作業できます。';} else {if (!data) throw Error('オーナーは発行した指示JSONを先に読み込んでください');const got = N.receive(data.file, data.events, x, f.name);await save({ ...data, events: got.events, ...(owner || !worker ? { receivedAt: new Date().toISOString() } : {}) });mode = owner || !worker ? 'owner' : 'staff';msg = got.duplicate ? '同じ結果は受領済みです。二重処理しません。' : '受付番号と全操作履歴を照合し、受領しました。';}}} catch (e) {msg = e.message;}await render();await syncSharedCsv();};i.click();}
  function holdFields(parent, j) {const type = select('確認できない内容', [['', '選んでください'], ...HoldReasons.options(j.platform)], parent),memo = input('詳しい状況（その他は必須）', 'text', parent);return () => {if (!type.value) throw Error('確認できない内容を選んでください');if (type.value === 'other' && !memo.value.trim()) throw Error('何を確認できなかったか入力してください');const label = HoldReasons.options(j.platform).find((x) => x[0] === type.value)[1];return label + (memo.value.trim() ? '：' + memo.value.trim() : '');};}
  function displayDate(value) {const n = Date.parse(value);return Number.isFinite(n) ? new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(n) : '未確認';}function link(text, url, p) {const a = el('a', text, p);a.href = url;a.target = '_blank';a.rel = 'noopener noreferrer';a.addEventListener('click', (e) => {if (!a.classList.contains('search-button') || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;const now = performance.now();if (recentSearch?.url === a.href && now - recentSearch.at < 2000) {e.preventDefault();return;}recentSearch = {url: a.href, at: now};const label = a.textContent;a.textContent = '検索ページを開いています…';setTimeout(() => {if (a.isConnected) a.textContent = label;}, 2000);});return a;}function copy(text, p, label, previewLabel = 'コメント全文を見る') {const copyKey=pendingKey(currentState()?.items.find(k=>k.id===selected));const b = el('button', label, p);b.dataset.copyStep = '1';b.dataset.copyText = text;const pasteHint = /^\d+$/.test(text) ? el('small', data?.file.items.find((x) => x.id === selected)?.platform === 'mercari' ? '価格欄を右クリック → 貼り付け' : '価格欄で Ctrl＋V を押して貼り付け', p) : null;if (pasteHint) {pasteHint.hidden = true;pasteHint.className = 'paste-hint';}b.onclick = async () => {let item;try{if(window.ryNormalUpdateRequired)throw Error(updateText);await staffGate([selected]);item=checkCopy(b,copyKey);if(item?.stage==='active'&&!/^\d+$/.test(text)&&Date.now()>=Date.parse(item.endAt))throw Error('セールが終了しました。終了処理に進んでください。');if(item?.stage==='price'&&item.priceAlignKind&&/^\d+$/.test(text))N.validateAlignment(currentState(),item,Date.now());if(item?.ownerNext)N.validateOwnerNext(currentState(),item,Date.now(),data.file);}catch(e){msg=e.message;await render();return;}if (!csvReady()) {msg = '日付が変わりました。最新Shops CSVを読み込んでください';await render();return;}try{beforeClipboard(item,text,b);}catch(e){msg=e.message;await render();return;}
    try {remember(item,N.release);await navigator.clipboard.writeText(text);if (pasteHint) pasteHint.hidden = false;b.dataset.copied = '1';b.classList.add('copy-selected');b.textContent = '✓ ' + label;guideSteps();b.classList.remove('copy-flash');void b.offsetWidth;b.classList.add('copy-flash');b.onanimationend = () => b.classList.remove('copy-flash');} catch {try{checkCopy(b,copyKey);}catch(e){msg=e.message;await render();return;}const t = el('textarea', '', p);t.dataset.workPreview='1';t.value = text;t.readOnly = true;t.select();msg = '選択した内容をコピーしてください。';$('message').textContent = msg;}};if (previewLabel && !/^\d+$/.test(text)) {const details = el('details', '', p);details.dataset.workPreview='1';el('summary', previewLabel, details);el('p', text, details);}return b;}
  const SALE_HEADERS = ['🔥先着1名様限定！特別セール🔥', '🔥気になっていた方へ！期間限定セール🔥', '🔥今がチャンス！特別価格にお値下げ中🔥', '🔥一点ものとの出会いに！期間限定の特別価格🔥', '🔥ゲリラ特別セール開始🔥'];
  function commentText(j, kind) {
    const request = j.saleMode === 'request',notice = kind === 'notice',now = Date.now();
    const base = notice ? j.salePrice : j.target,normal = notice ? j.normalPrice : j.before;
    if (!Number.isSafeInteger(base) || base < 300 || !request && (!Number.isSafeInteger(normal) || normal < 300)) throw Error('コメントの価格を確認できません');
    const amount = request ? Math.ceil(base * 80 / 100) : base;
    const fmt = (n) => n.toLocaleString('ja-JP');
    const end = notice ? Date.parse(j.endAt) : Date.parse(N.date(now + 3 * 86400000) + 'T00:00:00+09:00');
    if (!Number.isFinite(end) || end <= now) throw Error('セール期限が過ぎています。終了処理を確認してください');
    const midnight = new Date(end + 9 * 3600000).toISOString().slice(11, 19) === '00:00:00';
    const local = new Date(end + 9 * 3600000 - (midnight ? 1 : 0));
    const noticeLabel=notice&&j.pinpointKey&&!j.rescheduledSale?(N.date(now)===N.pinpointNoticeDate(j)?'明日終了・':'本日終了・'):'終了間近・';
    const deadline = local.getUTCMonth() + 1 + '/' + local.getUTCDate() + ' ' + (midnight ? '24' : local.getUTCHours()) + '時';
    const campaign = j.platform === 'mercari' && now >= Date.parse('2026-11-26T08:00:00+09:00') && now < Date.parse('2026-12-16T00:00:00+09:00');
    const seasonDay = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
    const head = campaign ? '♠️超メルカリ市 開催記念セール♠️' : seasonDay >= '2026-12-16' && seasonDay < '2026-12-26' ? '🎄年末・クリスマスセール🎄' : seasonDay >= '2026-12-26' && seasonDay < '2027-01-01' ? '♠️年越しセール♠️' : seasonDay >= '2027-01-01' && seasonDay < '2027-01-08' ? '🎍新春セール🎍' : '♠️期間限定セール♠️';
    if(j.staffPick&&!notice)return [head,'♦️'+deadline+'まで♦️','','✨'+fmt(normal)+'円 →【'+fmt(amount)+'円】✨',j.staffPick.hook,'','✅終了後は'+fmt(normal)+'円に戻します','気になっていた方はこの機会にどうぞ✨','※追加のお値下げはご遠慮ください'].join('\n');
    if (notice && !request) {
      const today = N.date(now), endDay = N.date(end - (midnight ? 1 : 0));
      const dayLabel = endDay === today ? '本日' : endDay === N.date(now + 86400000) ? '明日' : (local.getUTCMonth() + 1) + '/' + local.getUTCDate() + ' ';
      const timeLabel = (midnight ? '24' : local.getUTCHours()) + '時' + (!midnight && local.getUTCMinutes() ? local.getUTCMinutes() + '分' : '');
      let text = [head, '♦️' + dayLabel + timeLabel + 'で終了♦️', '',
        '✨' + fmt(normal) + '円 →【' + fmt(amount) + '円】✨',
        '✅終了後は' + fmt(normal) + '円に戻します', '',
        '気になっていた方はこの機会に✨', '他でもセール中です', '予告なく公開停止となる場合がありますのでご了承ください', '※追加のお値下げはご遠慮ください'].join('\n');
      if (j.platform === 'rakuma' && text.length > 140) text = text.replace('気になっていた方はこの機会に✨\n', '');
      if (j.platform === 'rakuma' && text.length > 140) throw Error('ラクマ用コメントが140文字を超えています。オーナーへ報告してください');
      return text;
    }
    let text;
    if (j.platform === 'rakuma') {
      text = [head, '♦️' + (notice ? noticeLabel : '先着1名様・') + deadline + 'まで♦️', '',
      '✨' + (request ? fmt(base) : fmt(normal)) + '円→【' + fmt(amount) + '円】✨', request ? '' : '値下げしました❗️', '',
      ...(request ? ['✅「購入希望」とコメントください', '✅確認後、価格を変更します'] : ['✅即購入大歓迎', '✅終了後は' + fmt(normal) + '円に戻します']),
      '✅一点もの・再入荷なし', '', '※追加のお値下げはご遠慮ください'].join('\n');
      if (text.length > 140) text = text.replace('に値下げしました', '').replace('✅確認後、価格を変更します\n', '').replace('✅一点もの・再入荷なし', '✅一点もの');
      if (text.length > 140) throw Error('ラクマ用コメントが140文字を超えています。オーナーへ報告してください');
    } else {
      text = [head, '♦️' + (notice ? noticeLabel : '先着1名様・') + deadline + 'まで♦️', '',
      '✨' + fmt(request ? base : normal) + '円 →【' + fmt(amount) + '円】✨', request ? '' : '値下げしました❗️', '',
      ...(request ? ['✅「値下げ依頼」ボタンを押す', '✅' + fmt(amount) + '円で申請するだけ', '✅この金額なら100％承認❗️', '', '一点もの・再入荷なし', '気になっていた方はこの機会に✨'] : ['✅コメントなし・即購入大歓迎', '✅一点もの・再入荷なし', '✅終了後は' + fmt(normal) + '円に戻します', '', '気になっていた方はこの機会に✨', 'そのまま購入手続きへどうぞ❗️']),
      '', '※追加のお値下げはご遠慮ください'].join('\n');
    }return text;
  }
  function finish(s, box) {el('h2', '作業終了', box);const done = N.dailySummary(data.file, data.events, Date.now());const recap = el('div', '', box);recap.className = 'daily-recap';el('h3', '本日の作業実績', recap);el('p', '価格変更 ' + done.price + '件 ／ セールコメント ' + (done.sale + done.announce) + '件 ／ 新規出品 ' + done.list + '件', recap);if (done.restore) el('p', 'セール終了処理 ' + done.restore + '件', recap);const month = N.monthlySummary(data.file, data.events, Date.now());el('h3', N.date(Date.now()).slice(0, 7) + ' 今月の作業実績', recap);el('p', '価格変更 ' + month.price + '件 ／ セールコメント ' + (month.sale + month.announce) + '件 ／ 新規出品 ' + month.list + '件', recap);el('small', '本人の引継ぎ済み履歴を集計。コピーのみ・コメント削除は件数に含みません。', recap);const progress = N.progress(s);el('p', 'このJSONの完了 ' + progress.completed + '/' + progress.total + '販路作業／残り ' + progress.remaining + '／保留 ' + progress.held + '／売却により作業不要 ' + progress.excluded, box);el('p', dirty() ? '未保存、または最後の保存後に変更があります。結果JSONを必ず保存してください。' : '最後の変更後の保存を確認済み。', box);button('結果JSONをダウンロード', download, box);link('結果JSONの提出フォルダを開く', 'https://drive.google.com/drive/folders/1JHkLM9rVcMcGPOWTCHLZABur7hxcEN0K', box);el('p', '結果JSONを保存したら、この提出フォルダへアップロードしてください。一時保存だけでは提出されません。', box);if (data.attempted) {button('保存先に結果JSONがあることを確認した', async () => {if (data.attempted !== JSON.stringify(data.events)) throw Error('最新の結果を保存してください');await save({ ...data, saved: data.attempted });}, box);el('p', '共有済み「出品管理 jsonデータ」にファイル名を変えずアップロードしてください。保存・提出確認だけではオーナー受領済みになりません。', box);button('Driveへの提出を確認した', async () => {if (dirty()) throw Error('ファイル保存を先に確認してください');await save({ ...data, submitted: true });}, box);}el('h3', '本日もお疲れさまでした !(^^)!', box);}
  async function confirmDailyCsv() {if (!pendingCsv || !pendingSharedCsv) throw Error('CSVを選択してください');const e = pendingCsv,raw = pendingSharedCsv;const events = N.append(data.file, data.events, { ...e, flowVersion: 37 }, Date.now());const r = await SharedShopsCsv.publish(raw.text, raw.name, raw.modified);await save({ ...data, events, sharedCsvRevision: r.revision, csvWorkDay: N.date(Date.now()), draft: null, submitted: false });pendingCsv = null;pendingSharedCsv = null;ending = false;msg = '本日のCSVを読み込み、保存を確認しました。作業を開始できます。';}
  function renderOwnerStatus(j,box){el('h3', '販売状態を記録する', box);el('p', '売れた販路がわかる場合は「売却済み」を選びます。Shopsの数量0だけを確認した場合は「Shops在庫なし」を選んでください。', box);const decision = select('オーナーの確認結果', [['', '選んでください'], ['missing', '未出品'], ['sold', 'この販路で売却済み'], ['shops_empty', 'Shops在庫なし（数量0）'], ['reincarnating', '転生出品中'], ['selling', '販売中へ戻す']], box);const resolvedUrl = input('確認したこの販路の商品URL', 'url', box);resolvedUrl.value = j.url || '';resolvedUrl.parentElement.hidden = true;const zero = input('Shopsの商品管理画面で数量0を確認しました', 'checkbox', box);zero.parentElement.hidden = true;decision.onchange = () => {resolvedUrl.parentElement.hidden = !['sold', 'selling'].includes(decision.value);zero.parentElement.hidden = decision.value !== 'shops_empty';};button('確認結果を記録', async () => {if (decision.value === 'reincarnating') {await apply({ op: 'reincarnating', itemId: j.id, confirmed: true });taskFilter = 'all';selected = null;return;}await apply({ op: 'owner_resolve', itemId: j.id, saleState: decision.value, url: resolvedUrl.value.trim(), confirmed: true, identityConfirmed: zero.checked });taskFilter = decision.value === 'selling' ? 'inspect' : decision.value === 'missing' ? 'unlisted' : decision.value === 'sold' ? 'sold' : 'all';selected = decision.value === 'shops_empty' ? null : j.id;}, box);}

  function filterFor(j){
    const t=Date.now();
    if(!j)return 'all';
    if(N.soldSource(currentState(),j))return 'sold';
    if(N.identityIssue(currentState(),j)&&!N.saleClosed(j,t))return 'identity_check';
    if(N.pinpointChoice(j,t))return 'pinpoint_choice';
    if(N.saleClosed(j,t))return 'sale_closed';
    if(j.stage==='hold')return 'hold';
    if(j.pinpointKey&&j.stage==='active'&&Date.parse(j.endAt)>t&&
       (j.announced||(!j.rescheduledSale&&N.date(t)<N.pinpointNoticeDate(j))))return 'wait';
    return 'all';
  }
  async function recordOwnerSale(j,via){
    if(!Object.hasOwn(N.soldChannels,via))throw Error('売れた販路を選んでください。');
    if(currentState().items.some(k=>k.productId===j.productId&&pendingWork(k)))throw Error('中断した作業があります。先に実施状況を確認してください。');
    await apply({op:'owner_resolve',itemId:j.id,saleState:'sold',decision:via,confirmed:true,identityConfirmed:true,
      targetEventId:j.lastEventId||'',url:j.url||''});
    taskFilter='sold';selected=j.id;reviewing=null;
    msg=j.code+' を'+N.soldChannels[via]+'で売却済みと記録しました。販売サイトの変更はありません。';
  }
  function renderOwnerChoice(j,box){
    el('h3','次の販売方法を選ぶ',box);
    el('p','売れた商品は「売却済み」を選んでください。過去の実施履歴は残ります。',box);
    const method=select('次に行う作業',[['','選んでください'],['sale','もう一度セールする'],['price','通常の5％値下げをする'],['relist','写真を撮り直して転生出品する'],['sold','売却済み']].filter(([key])=>!N.pinpointLimit(j,key)),box);
    if(N.pinpointLimit(j,'sale')||N.pinpointLimit(j,'price'))el('small','上限の2回に達した作業は選択肢から外しています。',box);
    const via=select('売れた販路',[['','選んでください'],...Object.entries(N.soldChannels)],box);
    const priceBox=el('div','',box),current=input('商品ページの現在価格','number',priceBox);
    current.value=j.ownerNext?.before?.normalPrice||j.normalPrice||j.marketReference?.current||'';
    const address=input('確認した商品URL','url',priceBox);address.value=j.url||'';address.parentElement.hidden=!!j.url;const note=el('p','',box),preview=el('strong','',box);preview.style.cssText='display:block;font-size:22px;margin:12px 0';
    const go=button('この方法で次へ',async()=>{
      if(method.value==='sold'){
        if(!via.value||!confirm(j.code+' ／ '+N.soldChannels[via.value]+'で売却済みですか？\nこの商品の全販路を通常作業から外します。販売サイトは変更しません。'))return;
        await recordOwnerSale(j,via.value);return;
      }
      if(method.value==='relist'){await apply({op:'owner_choice',itemId:j.id,decision:'relist',confirmed:true});taskFilter='all';selected=j.id;return;}
      await apply({op:'owner_choice',itemId:j.id,decision:method.value,currentPrice:Number(current.value),url:address.value.trim(),identityConfirmed:true,conflict:false,confirmed:true});selected=j.id;taskFilter='all';
    },box);
    const refresh=()=>{
      const sold=method.value==='sold';via.parentElement.hidden=!sold;
      priceBox.hidden=!['sale','price'].includes(method.value);preview.textContent='';
      go.textContent=sold?'売却済みを記録':'この方法で次へ';go.disabled=!method.value||sold&&!via.value;
      if(sold){note.textContent='同じ商品の全販路を作業一覧から外します。価格の入力は不要です。';return;}
      note.textContent=method.value==='relist'?'写真撮影・見直し・出品を行う予定として保存します。まだ実施済みにはしません。':method.value==='sale'?'商品ページで販売中・商談なし・現在価格を確認してください。通常の割引率でセールを行い、3日目24時に終了します。':method.value==='price'?'商品ページで販売中・商談なし・現在価格を確認してください。5％値下げし、セールコメントは投稿しません。':'';
      if(['sale','price'].includes(method.value)){try{const p=N.ownerChoiceProposal(j,method.value,Number(current.value));preview.textContent=Number(current.value).toLocaleString()+'円 → '+p.target.toLocaleString()+'円（'+p.rate+'％引き）';}catch(e){preview.textContent=e.message;go.disabled=true;}}
    };
    method.onchange=via.onchange=refresh;current.oninput=refresh;refresh();
  }

function readChannels(text){
 const lines=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
 if(lines.shift()!=='管理番号,Shops商品ID,販路,出品ID,状態,通常価格,現在価格,開始,終了,入札数,確認日時')throw Error('販路照合CSVの列が違います');
 const out=[],seen=new Set;
 for(const line of lines){
 const [code,key,name,id,state,base,price,start,end,bids,at,...extra]=line.split(',').map(x=>x.trim().replace(/^"(.*)"$/,'$1'));
 const time=x=>/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(x)?Date.parse(x.replace(' ','T')+':00+09:00'):NaN;
 const unique=key+'/'+name,from=time(start),to=time(end),stamp=time(at);
 if(extra.length||!code||!key||!['個人メルカリ','ラクマ','Yahoo!フリマ','ヤフオク'].includes(name)||seen.has(unique)||!Number.isFinite(stamp)||stamp>Date.now()||!['未出品','販売中','セール中','予約','停止','売却済み','商談中'].includes(state))throw Error('照合CSVの日時・重複・状態を確認してください');
 if(['販売中','セール中','予約'].includes(state)&&(!id||![base,price].every(n=>/^\d+$/.test(n)&&+n>=300)||(['セール中','予約'].includes(state)&&!(to>from))||name==='ヤフオク'&&(!/^\d+$/.test(bids)||!(to>stamp))))throw Error(code+' の価格・期間・入札数を確認してください');
 seen.add(unique);out.push({code,key,name,id,state,base,price,from,to,bids,stamp})
 }
 if(!out.length)throw Error('照合情報がありません');return out
}
function schedule(text){
 return ShopsCsvReview.parse(text,'update').rows.map(r=>{
 const date=k=>{const m=r[k]?.match(/^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d)$/);if(!m)return NaN;return Date.parse(m[1]+'-'+m[2]+'-'+m[3]+'T'+m[4]+':'+m[5]+':00+09:00')};
 const x={id:r['商品ID'],code:r['SKU1_商品管理コード'],price:+r['値引き後の表示価格'],base:+r['値引き前の価格'],from:date('値引き開始日時'),to:date('値引き終了日時')};
 if(!x.id||!(x.price>=300&&x.price<x.base&&x.to>x.from))throw Error('予約の価格・期間を確認してください');return x
 })
}
function crossView(s,j,worker,cache,now){
 const money=n=>Number.isInteger(+n)&&+n>=300?Number(n).toLocaleString('ja-JP')+'円':'未確認';
 const date=t=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
 const lines=[],warnings=[],catalog=s.csv?.catalog?.filter(x=>x.code===j.code)||[],c=catalog.length===1?catalog[0]:null;
 const key=j.productId||c?.shopItemId;
 if(!c||!key||key!==c.shopItemId)warnings.push('Shops商品照合待ち');
 else{
 lines.push('Shops　通常 '+money(c.price)+' ／ CSV表示 '+money(c.displayPrice));
 const dates=j.staffPick?.shopsSale;if(Array.isArray(dates))lines.push('配布時のShops予約 '+dates.join('〜'));
 const match=cache?.rows?.filter(x=>x.id===key&&x.to>now)||[];
 for(const x of match){
 if(x.code&&x.code!==j.code||x.base!==c.price){warnings.push('予約と商品情報が不一致');continue}
 const when=x.from<=now?'開催時間内':'予約';
 lines.push('Shops '+when+' '+money(x.price)+' '+date(x.from)+'〜'+date(x.to));
 if(j.rx&&x.from< Date.parse(j.rx[0].slice(0,10)+'T00:00:00+09:00')+3*86400000&&x.to>now&&['5%','10%'].includes(j.rx[8]))warnings.push('Shopsとセール期間が重複')
 }
 lines.push(cache?.rows?'予約CSV '+date(cache.at)+(match.length?'':' 時点の該当予定なし'):'Shops予約 未確認')
 }
 for(const [platform,name] of Object.entries({mercari:'個人メルカリ',rakuma:'ラクマ',yahoo_flea:'Yahoo!フリマ',auction:'ヤフオク'})){
 const group=s.items.filter(x=>x.productId===key&&x.code===j.code&&x.platform===platform&&!x.identityRetired);
 const a=group.length===1?group[0]:null;
 let msg='未確認';
 if(j.rx&&platform==='mercari')msg='統計取得時 '+money(j.rx[4]);
 else if(a){
 if(a.stage==='active'){msg='通常 '+money(a.normalPrice)+' → セール '+money(a.salePrice)+(Number.isFinite(+a.endAt)&&a.endAt?' 期限 '+date(+a.endAt):'');if(a.id!==j.id)warnings.push(name+'のセール記録あり')}
 else if(a.stage==='sold')msg='売却記録あり';
 else if(a.stage==='hold')msg='保留';
 else if(a.stage==='unlisted')msg='未出品記録';
 else if(a.marketReference)msg='通常 '+money(a.marketReference.normal)+' ／ 確認時 '+money(a.marketReference.current)+' '+date(a.marketReference.at);
 else if(a.lastCompleted?.price)msg='前回記録 '+money(a.lastCompleted.price);
 }
 const q=cache?.channels?.find(x=>x.key===key&&x.name===name);
 if(q){
 const registered=j.rx&&platform==='mercari'?j.rx[1]:a?.url?.split(/[?#]/)[0].split('/').filter(Boolean).at(-1);
 const mismatch=q.code!==j.code||registered&&registered!==q.id||!c||c.shopItemId!==key;
 const stale=Math.floor((now+32400000)/86400000)!==Math.floor((q.stamp+32400000)/86400000);
 if(mismatch||stale||q.to&&q.to<=now||q.state==='予約'&&q.from<=now||q.state==='セール中'&&q.from>now){warnings.push(name+'再照合');msg+=' ／ '+(mismatch?'商品不一致':'期限切れ')}
 else{
 msg=q.state+' '+date(q.stamp)+'確認'+(q.price?' 通常 '+money(q.base)+' ／ 現在 '+money(q.price):'')+(q.from?' 開始 '+date(q.from):'')+(q.to?' 終了 '+date(q.to):'')+(q.bids?' 入札 '+q.bids+'件':'');
 if(['停止','商談中','売却済み','セール中'].includes(q.state)||q.state==='予約'&&q.from<now+259200000||+q.bids>0||j.rx&&platform==='mercari'&&+q.price!==+j.rx[4])warnings.push(name+'の状態を確認')
 }}
 lines.push(name+'　'+msg)
 }
 return {lines,warnings,stop:!!j.rx&&warnings.length>0}
}
function showCross(s,j,box){
 const key='ry132_schedule_'+worker;const before=localStorage.getItem(key);
 let cache;try{cache=JSON.parse(before)}catch{}
 const view=crossView(s,j,worker,cache,Date.now());
 const panel=el('details','',box);
 el('summary','販路別の価格・セール ｜ '+(view.warnings.join('・')||'確認できた記録を見る'),panel);
 if(view.warnings.length)panel.open=true;
 for(const line of view.lines)el('div',line,panel);
 el('small','記録時点の情報です。未確認は未出品を意味しません。ヤフオクの入札・終了はオーナー確認。',panel);
 if(worker==='OWNER'){
 const field=input('Shops予約（変更・終了用）または販路照合CSVを取り込む','file',panel);field.accept='.csv';
 field.onchange=async()=>{try{if(!field.files[0])return;const f=field.files[0],b=await f.arrayBuffer();if(before!==localStorage.getItem(key))throw Error('別画面で更新済みです。再読み込みしてください');let t=new TextDecoder().decode(b);if(!t.includes('処理フラグ')&&!t.includes('Shops商品ID'))t=new TextDecoder('shift_jis').decode(b);
 if(t.includes('Shops商品ID,販路,')){
 const channels=readChannels(t);
 if(channels.some(q=>cache?.channels?.some(old=>old.key===q.key&&old.name===q.name&&old.stamp>q.stamp)))throw Error('古い照合情報です');
 const rest=(cache?.channels||[]).filter(x=>!channels.some(q=>q.key===x.key&&q.name===x.name));
 localStorage.setItem(key,JSON.stringify({...cache,channels:[...rest,...channels]}));await render();return
 }
 const next={...cache,at:f.lastModified,rows:schedule(t)};
 if(!next.rows.length||next.at<cache?.at)throw Error('空または古い予約CSVです');
 localStorage.setItem(key,JSON.stringify(next));await render()
 }catch(e){alert(e.message)}}
 }
 return view.stop
}
function reactionQueue(){
 const key='ry_owner_reaction_1',logKey=key+'_facts',today=()=>fmt(Date.now());
let rows=[],raw='',logs={},original='';
function read(){
 raw=localStorage.getItem(key)||'[]';rows=JSON.parse(raw);
 original=localStorage.getItem(logKey)||'{}';logs=JSON.parse(original);
}
function add(el,tag,t){const n=document.createElement(tag);n.textContent=t;el.append(n);return n}
function card(el,r){
 const [stamp,id,title,start,p,v,l,code,plan,why]=r,art=add(el,'article','');
 if(id){
 const clock=add(art,'p','');
 const updateAge=()=>{const mins=Math.floor((Date.now()-Date.parse(start))/60000);
 clock.textContent='出品 '+new Date(start).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+'（日本時間） ｜ '+(mins<0?'日時要確認':(mins>=1440?Math.floor(mins/1440)+'日 ':'')+Math.floor(mins/60)%24+'時間'+mins%60+'分経過')};
 updateAge();const timer=setInterval(()=>{if(!clock.isConnected)clearInterval(timer);else updateAge()},60000)
 }
 const a=add(art,id?'a':'span',(code?code+' ｜ ':'')+title+(id?' ↗':''));
 if(id){a.className='product-direct';a.dataset.likeStamp=stamp;a.dataset.likeCount=String(l);a.href='https://jp.mercari.com/item/'+id;a.target='_blank';a.rel='noopener noreferrer'}
 add(art,'p',stamp+'時台の統計 ｜ 取得時 '+(id?Number(p).toLocaleString()+'円 ｜ ':'')+'閲覧 '+v+' ｜ いいね '+l+(+v?'（'+(100*l/v).toFixed(1)+'%）':''));

 if(blocked){add(art,'p',blocked);if(pending(history(id).at(-1)))add(art,'p','既存の作業を照合してください。新しい変更は保留。');return}
 work(art,r)
}
let blocked='',overlap=false;const source=localStorage.getItem('ry132_schedule_OWNER');
const day=86400000,fmt=n=>new Date(n+32400000).toISOString().slice(0,10);
function history(id){return Object.values(logs).filter(f=>f.id===id).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))}
function pending(f){return f&&['start','selling','restore','delete','price','review','sold','hold'].includes(f.stage)}
function nextLabel(r){
 const f=history(r[1]).at(-1);
 if(f?.stage==='selling')return Date.now()>=f.end?'終了・価格復帰':f.posted?'セール終了待ち':'開始コメント確認';
 if(f?.stage==='delete')return 'コメント削除';
 if(f?.stage==='done')return '終了後の再判定';
 if(f?.stage==='sold')return '売却済み';
 if(['hold','review'].includes(f?.stage))return '保留・要確認';
 if(['price','start'].includes(f?.stage))return '価格変更の確認';
 if(f&&fmt(Date.parse(f.at))===today()&&f.stage!=='cancel')return '本日確認済み';
 return r[8]==='維持'?'価格維持の確認':r[8]?r[8]+'引き案':'再判定待ち'
}
function work(art,r){
 const yen=n=>Number(n).toLocaleString('ja-JP');
 const [stamp,id,title,start,p,v,l,code,plan,why]=r,all=history(id),last=all.at(-1),now=Date.now();
 const label=t=>add(art,'h3',t),note=t=>add(art,'div',t);
 function valid(){if(source!==localStorage.getItem("ry132_schedule_OWNER"))throw Error("販路情報の更新あり。再読み込みしてください");if(!csvReady())throw Error("本日のCSVを更新してください");
 if((localStorage.getItem(key)||'[]')!==raw||(localStorage.getItem(logKey)||'{}')!==original||window.ryNormalUpdateRequired)throw Error('更新があります。再読み込みしてください');
 }
 function btn(t,fn){const b=add(art,'button',t);b.type='button';b.style.margin='5px';b.onclick=()=>{try{valid();fn(b)}catch(e){alert(e.message)}}}
 function copy(t,value,limit=Infinity){if(t==='金額コピー')t='金額 '+Number(value).toLocaleString()+'円をコピー';btn(t,b=>{if(Date.now()>=limit){render();return}navigator.clipboard.writeText(String(value)).then(()=>b.textContent='コピー済み・未記録').catch(()=>alert('コピーできませんでした'))});const control=art.lastElementChild;control.dataset.copyStep='1';control.dataset.stepLabel=t;control.dataset.copyText=String(value);if(Number.isFinite(limit)){const tick=setInterval(()=>{if(!control.isConnected||Date.now()>=limit){clearInterval(tick);control.disabled=true}},1000)}}
 function save(data,result,stage,changed=false){
 valid();const at=new Date().toISOString(),out=JSON.stringify({...logs,[id+'/'+at+'/'+stage]:{...data,at,stage,result,changed}});
 localStorage.setItem(logKey,out);if(localStorage.getItem(logKey)!==out)throw Error('保存失敗');render()
 }
 function act(t,f,s,c=false,limit=Infinity){btn(t,b=>{if(!b.dataset.confirmed){b.dataset.confirmed='1';b.textContent='確定する ｜ '+f.code+' '+t;const cancel=add(art,'button','確認を取り消す');cancel.onclick=()=>render();return}if(Date.now()>=limit){render();return}save(f,t,s,c)})}
 if(last?.stage==='sold'){label('売却済み ｜ 併売停止を確認');return}
 const f=pending(last)?last:null;
 if(f){
 const {stage,target,base,end,round}=f;
 if(stage==='review'||stage==='hold'){label('保留中 ｜ 商品ページと作業履歴を照合');if(stage==='review')act('元の作業を再確認する',f,f.resume);else act('未実施を確認・次回統計で再判定',f,'skip');act('売却済みを記録',f,'sold');return}
 label(stage==='price'?'初回100円引き ｜ '+yen(target)+'円':'第'+round+'回セール ｜ '+yen(target)+'円 → 終了時 '+yen(base)+'円（'+fmt(end-1)+' 24時まで）');
 if(stage!=='selling'||!f.posted)note('商品ページを確認し、未実施の操作だけコピーして貼り付けます。すでに実施した場合は記録だけ進めます。');
 if(stage==='price'||stage==='start'){
 if(stage==='price'&&today()===f.stamp.slice(0,10)||stage==='start'&&now<end&&today()===f.stamp.slice(0,10))copy('金額コピー',target,Date.parse(today()+'T00:00:00+09:00')+day);
 act(yen(target)+'円に変更済みを記録',f,stage==='price'?'boost':'selling',true);
 act('未実施・変更前の価格を確認して取消',f,'cancel')
 }
 if(stage==='selling'&&now<end){
 if(!f.posted){
 const msg=f.template===2&&window.OwnerDaily?window.OwnerDaily.comment({currentPrice:base},{price:target,endDate:fmt(end-1)},Date.parse(f.at)):'期間限定セールのお知らせ\n'+fmt(end-1).slice(5).replace('-','/')+' 24時まで、'+base.toLocaleString()+'円から'+target.toLocaleString()+'円に値下げしました。\n終了後は'+base.toLocaleString()+'円に戻します。';
 note(msg);copy('開始コメントをコピー',msg,end);act('コメント投稿済みを記録',{...f,posted:true},'selling',false,end)
 }else note('終了待ち ｜ 再告知なし')
 }
 if(stage==='selling'&&now>=end){note('終了処理 ｜ 販売中・商談なし・現在価格が'+yen(target)+'円であることを確認。');copy('元値 '+yen(base)+'円をコピー',base);act(yen(base)+'円に復帰済みを記録',f,'delete')}
 if(stage==='delete'){note('今回のセールコメントだけを削除してください。');act('削除済み・コメントなしを確認して終了',f,'done')}
 act('売却済みを記録',f,'sold');act('商談・金額違いで保留',{...f,resume:stage},'review');return
 }
 const finished=all.filter(x=>x.stage==='done'),prev=finished.at(-1),boost=all.find(x=>x.stage==='boost');
 if(prev){
 const due=Date.parse(prev.at)+7*day;
 if(finished.length>=2){label('2回終了 ｜ 追加値下げなし・販売方法を再検討');return}
 if(now<due||Date.parse(stamp.replace(' ','T')+':00:00+09:00')<due){label('第1回終了 ｜ '+new Date(due).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' 以降の統計で第2回を再判定');return}
 }
 if(!plan){note(why||'最新の候補判定待ち');return}
 if(last?.stage==='boost'&&last.at&&fmt(Date.parse(last.at))===today()){label('初回100円引き済み ｜ '+yen(last.target)+'円。翌日の統計で再判定');return}
 if(last&&last.stage!=='cancel'&&last.at.slice(0,10)&&fmt(Date.parse(last.at))>=stamp.slice(0,10)){label('記録済み ｜ '+last.result+'。翌日の統計で再確認');return}
 if(stamp.slice(0,10)!==today()||all.some(x=>x.changed&&!x.stage||x.code!==code)||all.filter(x=>x.changed&&Date.parse(x.at)>now-7*day).length>=2){label('最新の統計・変更履歴を再確認');return}
 const base=prev?.base??boost?.base??Number(p),round=finished.length+1;
 if(+p!==(prev?.base??boost?.target??+p)||plan==='100円'&&(prev||boost)){label('再判定待ち ｜ 元値や初回履歴を確認');return}
 const target=plan==='100円'?base-100:plan==='維持'?+p:Math.floor(base*(100-parseInt(plan))/10000)*100;
 const end=Date.parse(today()+'T00:00:00+09:00')+3*day,data={id,title,code,start,p,v,l,stamp,plan,base,target,end,round,template:2};
 label(plan==='維持'?'価格維持':plan==='100円'?'初回100円引き → '+yen(target)+'円':'第'+round+'回 '+plan+'セール → '+yen(target)+'円 ｜ '+fmt(end-1)+' 24時まで。終了後 '+yen(base)+'円');
 note(why);
 if(plan!=='維持')note('① 商品と価格・商談・担当・利益を照合　② 開始後に金額をコピー　③ 反映後に記録。'+(plan==='100円'?'コメントは不要です。':'記録後に開始コメントが出ます。'));
 if(plan==='維持')act('維持を記録',data,'keep');
 else if(overlap)note('他販路の予約・商品情報の確認待ち。新しい値下げは保留してください。');else if(target>=300&&target<+p)act('現価格・商談なし・担当・利益を確認して開始',data,plan==='100円'?'price':'start',false,end-2*day);
 act('保留',data,'hold');act('売却済みを記録',data,'sold')
}
function tasks(){
 const list=new Map(rows.filter(r=>r[8]).map(r=>[r[1],r]));
 for(const id of new Set(Object.values(logs).map(x=>x.id))){
 const f=history(id).at(-1);
 if(f.title&&(pending(f)||f.stage==='done'||f.stage==='boost')&&!list.has(id))list.set(id,rows.find(r=>r[1]===id&&r[7]===f.code)||[f.stamp,id,f.title,f.start,f.p,f.v,f.l,f.code,'','最新の候補判定待ち'])
 }
 return [...list.values()]
}

read();
return {list:tasks(),nextLabel,show(el,r,reason,stop){blocked=reason;overlap=stop;card(el,r)}}
}


  async function renderView() {if (recovery) {recoveryView();return;}if (data && !csvReady()) {document.querySelector('h1').textContent = '商品管理｜本日の作業を開始';$('tools').replaceChildren();$('list').replaceChildren();$('detail').replaceChildren();$('nav').replaceChildren();$('source').textContent = '';$('message').textContent = msg;document.querySelector('footer').hidden = true;link('① Google Driveで最新Shops CSVを取得 ↗', 'https://drive.google.com/drive/folders/1D0E0xazH8_QBpcy0OiCoHNGO4C373HrG', $('tools'));button('② 最新Shops CSVを読み込む', () => load('csv'), $('tools'));el('p', '最新CSVの読み込みが完了すると、商品一覧と作業ボタンが表示されます。', $('detail'));if (pendingCsv) {el('p', '選択したCSV：' + pendingCsv.fileName, $('detail'));el('small', 'Driveで最新のファイルを選んだことを確認してください。', $('detail'));button('このCSVを読み込んで作業開始', confirmDailyCsv, $('detail'));}return;}document.querySelector('footer').hidden = false;document.title = '商品管理｜' + (owner ? 'オーナー確認｜' : '') + (worker ? (worker === 'OWNER' ? 'オーナー' : worker + 'さん') + 'の作業' : 'Aさん・Bさんの作業');document.querySelector?.('h1') && (document.querySelector('h1').textContent = document.title);$('tools').replaceChildren();const currentCsv = data ? currentState().csv : null;const csvCurrent = csvReady();const csvButton = button(csvCurrent ? '✓ 本日のCSV取込済み（更新する）' : '① 最新Shops CSVを読み込む', () => load('csv'), $('tools'), !data);csvButton.setAttribute('aria-label', '作業前に最新Shops CSVを読む');csvButton.setAttribute('style', csvCurrent ? 'background:#166534;border-color:#86efac' : 'background:#92400e;border-color:#fbbf24');const jsonButton = el('button',data ? '✓ JSON読込済み（追加・変更・結果）' : '初回だけ：担当JSONを読み込む',$('tools'));jsonButton.disabled=fault;jsonButton.onclick=()=>{if(!window.RY132Saving&&!fault)load('json');};jsonButton.setAttribute('aria-label', '初回の指示JSON／結果JSONを読む');jsonButton.setAttribute('style', data ? 'background:#334155;border-color:#64748b' : 'background:#176e83;border-color:#85d8ee');button('一時保存', temporarySave, $('tools'), !data);button('作業終了', () => ending = true, $('tools'), !data);const previous = data ? [...data.events].reverse().find((e) => e.itemId && ['execute', 'announce', 'restore', 'sold', 'hold'].includes(e.op)) : null;if (data && currentState().reportUndo) button('直前の記録を取り消して戻る', undoReport, $('tools'));if (previous) button('直前の商品を確認', () => {const t=Date.now(),last=N.due(currentState(),t).find(item=>item.id===previous.itemId);
       taskFilter=last&&N.quietWait(last,t)?'wait':filterFor(last);
       selected=previous.itemId;reviewing = previous.itemId;editing = null;ending = false;}, $('tools'));if (ending) button('作業一覧へ戻る', () => ending = false, $('tools'));button(worker === 'OWNER' || owner ? 'オーナー用入口へ戻る' : '出品管理ホームへ戻る', async () => {if (data) await temporarySave();location.href = worker === 'OWNER' || owner ? 'owner-work.html' : 'index.html';}, $('tools'));$('message').textContent = msg;$('list').replaceChildren();$('detail').replaceChildren();$('nav').replaceChildren();const box = $('detail');if (!data) {if (!worker) {for (const who of ['A', 'B']) {link(who + 'さんの作業画面', 'single-work.html?normal=1&worker=' + who, box);el('br', '', box);link('オーナー：' + who + 'さんの結果確認', 'single-work.html?normal=1&worker=' + who + '&owner=1', box);el('br', '', box);}}el('p', 'オーナーから渡された通常業務の指示JSONを読み込んでください。既存1件用の記録は別保存で保全されています。', box);return;}
    const s = currentState();if (!csvCurrent) el('p', '本日のCSVは未確認です。左端のCSVボタンから取り込んでください。', box);$('source').textContent = '受付 ' + data.file.receiptId + '／担当' + data.file.assignee + '／' + new Set(s.items.map((j) => j.productId)).size + '商品・' + s.items.length + '作業（3販路）／CSV ' + (s.csv ? s.csv.fileName + '・確認 ' + displayDate(s.csv.at) : '未取込') + '／Driveの自動取得・最新判定はしていません';const progress = N.progress(s);$('source').textContent += '／完了 ' + progress.completed + '/' + progress.total + '販路作業・残り ' + progress.remaining + '（保留 ' + progress.held + '／売却により作業不要 ' + progress.excluded + '）';if (pendingCsv) {el('p', '選択したCSV：' + pendingCsv.fileName + '。ファイル名の日付だけでは最新と判断しません。Driveの作成・更新日時を確認してください。', box);button('このCSVを読み込んで作業開始', confirmDailyCsv, box);return;}
    if (ending) {finish(s, box);return;}if (mode === 'owner') {ownerIdentityList(s, box);el('h2', '結果受領後の進捗', box);el('p', '最終受領：' + (data.receivedAt || '未受領') + '。未返却の作業は見えません。', box);el('p', '実施済みの販路 ' + new Set(data.events.filter((e) => e.op === 'execute').map((e) => e.itemId)).size + '／保留 ' + s.items.filter((j) => j.stage === 'hold').length, box);for (const j of N.due(s, Date.now())) el('p', j.code + '／' + P[j.platform] + '／' + (j.task==='sold'?'売却記録済み':j.task==='sold_elsewhere'?'売却により作業不要':j.stage) + '／実施回数 ' + j.round + (j.reason ? '／' + j.reason : ''), box);return;}
    if (data.pendingStockCheck) {stockCheckPanel(s, box);return;}
    if (data.pendingSoldReport && data.file.assignee === 'OWNER') {await save({ ...data, pendingSoldReport: null });selected = null;reviewing = null;editing = null;taskFilter = 'all';msg = '記録しました。次の作業へ進めます。';$('message').textContent = msg;}
    if(data.pendingSoldReport&&!data.pendingSoldReport.startsWith('【購入希望'))await save({...data,pendingSoldReport:null});
    renderExceptionReports(s,$('tools'));if (data.pendingSoldReport) {if (s.reportUndo) button('直前の記録を取り消して戻る', undoReport, box);el('h2', data.pendingSoldReport.startsWith('【購入希望') ? 'オーナー対応へ引継ぎ・スタッフ作業終了' : data.pendingSoldReport.startsWith('【Shops') ? 'Shops在庫なしを記録しました' : data.pendingSoldReport.startsWith('【保留') ? '保留を記録しました' : '売却を記録しました・報告してこの商品の作業終了', box);el('p', data.pendingSoldReport.startsWith('【Shops') ? '販売中の商品が見つからなかった場合も、下の報告文をコピーし、オーナーへChatworkで送ってください。見つかった場合は管理番号と商品URLも報告文に入ります。' : data.pendingSoldReport.startsWith('【この販路で売却済み】') ? '下の報告文をオーナーへ送れば、この商品は終了です。同じ商品の他販路も確認・値下げ・出品は不要です。コピーだけでは送信されません。' : '下の報告文をコピーし、オーナーへChatworkで送ってください。', box);const pre = el('pre', data.pendingSoldReport, box);pre.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;background:#101722;padding:12px;border-radius:8px;font:inherit';button('報告文をコピーして次へ', async () => {await navigator.clipboard.writeText(data.pendingSoldReport);await save({ ...data, pendingSoldReport: null });msg = '報告文をコピーしました。Chatworkでオーナーへ送信してください。';}, box);return;}
    const soldProducts=new Set(s.items.filter(j=>j.stage==='sold').map(j=>j.productId));if(soldProducts.size){el('p','売却記録済み '+soldProducts.size+'商品。同じ商品の他販路も通常の作業一覧から外しています。'+(data.file.assignee==='OWNER'?'在庫・併売停止が未対応の場合のみ確認してください。':'記録でスタッフ作業は終了です。個別報告は不要です。'),$('nav'));button('売却記録・他販路の作業不要を見る',()=>{taskFilter='sold';selected=null;},$('nav'));}const manualIds = manualAddedIds(data.file);const issueIds = new Set(N.identityIssues(s).filter(x=>{const j=s.items.find(j=>j.id===x.itemId);return !N.soldSource(s,j)&&!N.saleClosed(j,Date.now());}).map((x) => x.itemId));const listTime=Date.now();
    if(s.staffImports?.length){
      const latest=s.staffImports.at(-1),today=N.date(listTime);
      const remaining=s.items.filter(j=>j.staffPick&&!j.staffStarted&&['wait','sale'].includes(j.stage)&&today<=N.pickThrough(s,j)&&!issueIds.has(j.id)&&!(staffPage()&&responsibility?.owned(j)));
      const banner=el('div','',$('nav'));banner.className='panel';
      const delayed=remaining.map(j=>({at:N.nextStaffTime(j,listTime),through:N.pickThrough(s,j)})).filter(x=>x.at>listTime);
      el('strong','ピンポイント　今確認できる商品 '+(remaining.length-delayed.length)+'件',banner);
      if(delayed.length){
        const future=delayed.filter(x=>N.date(x.at)<=x.through);
        if(future.length)el('p','待機中 '+future.length+'件。次は '+displayDate(new Date(Math.min(...future.map(x=>x.at))).toISOString())+' から順次表示。JSONの再読込は不要です。',banner);
        if(future.length<delayed.length)el('p','開始期限までに待機が明けない商品 '+(delayed.length-future.length)+'件は作業不要です。',banner);
      }
      el('p','前回の取込　追加 '+latest.accepted+'件 ／ 対象外 '+latest.blocked.length+'件　開始期限 '+latest.through,banner);
      if(s.staffBatch)el('p','通常の値下げ・新規出品は休止中です。実施中の商品の終了処理・告知を優先してください。',banner);
      const history=el('details','',banner);el('summary','追加履歴と対象外の理由',history);
      for(const r of [...s.staffImports].reverse()){
        el('p',r.batchId+'　追加 '+r.accepted+'件 ／ 開始期限 '+r.through,history);
        for(const b of r.blocked)el('p',b.code+'　'+b.reason,history);
      }
      if(s.staffBatch?.blocked.length)el('p','旧配布の対象外　'+s.staffBatch.blocked.join('、'),history);
    }else if(s.staffBatch){
      const picks=s.items.filter(j=>j.staffPick),started=picks.filter(j=>j.staffStarted).length;
      const banner=el('div','',$('nav'));banner.className='panel';
      el('strong','年末ピンポイント　開始済み '+started+' ／ '+picks.length+'件'+(s.staffBatch.second?'（第2弾まで取込済み）':'（第1弾取込済み）'),banner);
      el('p','通常の値下げ・新規出品は休止中です。終了処理、告知、ピンポイントの順で進めてください。',banner);
      if(s.staffBatch.blocked.length)el('p','状態が変わったため対象外　'+s.staffBatch.blocked.join('、'),banner).className='notice';
      if(N.date(listTime)>s.staffBatch.through)el('p','新規の開始期間は終了しました。実施済みの商品の終了処理をお願いします。',banner);
    }
    let unfinished;const showInAll=j=>j.rx?true:unfinished?.has(j.id)||(!s.staffBatch||['restore','announce','inspect','sale'].includes(j.task)||j.replyWaiting||j.replyPriority)&&!N.quietWait(j,listTime)&&!['pinpoint_choice', 'owner_pinpoint', 'sale_closed', 'identity_check', 'sold', 'sold_elsewhere', 'listing_skipped', 'deleted', 'identity_retired', 'stock_empty', 'reincarnating', ...(data.file.assignee === 'OWNER' ? ['hold'] : [])].includes(j.task);
    const allRows = N.due(s, listTime).filter(j=>j.task!=='staff_parked'||issueIds.has(j.id)).map((j) => {const c = !issueIds.has(j.id) && s.csv?.catalog.find((c) => c.shopItemId === j.productId && c.code === j.code);return { ...j, title: c ? c.title : j.title, task: staffPage()&&responsibility?.owned(j)?'owner_pinpoint':N.soldSource(s,j) ? j.task : j.listingSkipped ? 'listing_skipped' : j.deletedListing ? 'deleted' : issueIds.has(j.id) ? 'identity_check' : j.task };}).filter((j,i,rows)=>j.task!=='identity_check'||rows.findIndex(k=>k.task==='identity_check'&&k.productId===j.productId)===i);unfinished=openWorkList(allRows);
 const rx=worker==='OWNER'&&!owner&&data.file.assignee==='OWNER'?reactionQueue():null;
 if(rx){
 const existing=new Set(s.items.map(j=>j.code));
 for(const r of rx.list){
 const c=s.csv?.catalog?.filter(x=>x.code===r[7])||[];
 const reason=existing.has(r[7])?'通常作業と重複するため操作停止。通常の履歴を確認してください。':c.length!==1||!(c[0].stock>0)?'Shops在庫・商品情報の照合待ち。価格変更なし。':'';
 allRows.push({id:'rx/'+r[1],platform:'mercari',code:r[7],title:r[2],task:'reaction',rxLabel:rx.nextLabel(r),rx:r,blocked:reason})
 }
 }
 if (issueIds.size) {el('p', '商品情報の確認待ち ' + new Set(allRows.filter((j) => issueIds.has(j.id)).map((j) => j.productId)).size + '商品。該当商品だけ操作を止めています。', $('nav')).style.color = '#ff8a8a';button('商品情報の確認待ちを見る', () => {taskFilter = 'identity_check';selected = null;}, $('nav'));}const category = (j) => j.rx?'reaction':j.task === 'staff_expired'?'hold':j.task === 'sold_elsewhere' ? 'sold' : ['owner_pinpoint', 'listing_skipped', 'deleted', 'identity_check', 'identity_retired'].includes(j.task) ? j.task : j.task === 'stock_empty' ? 'stock_empty' : j.task === 'restore' ? j.saleMode === 'request' ? 'cleanup' : 'restore' : ['pinpoint_choice', 'sale_closed', 'announce', 'price', 'sale', 'list', 'inspect', 'wait', 'owner', 'relist_planned', 'hold', 'sold', 'unlisted', 'reincarnating'].includes(j.task) ? j.task : 'other';const groups = [['all', 'すべて'],...(rx?[['reaction','新規出品の反応・セール']]:[]), ...(data.file.assignee==='OWNER'?[['pinpoint_choice','ピンポイント終了後（任意）']]:[]), ['owner_pinpoint','オーナー担当・作業不要'], ['identity_check', '商品情報の確認待ち'], ['identity_retired', '別商品・旧作業終了'], ['restore', 'セール終了・価格を戻す'], ['cleanup', 'セール終了・コメント削除'], ['announce', 'セール終了の告知'], ['price', '通常値下げ'], ['sale', 'セール開始'], ['list', '新規出品'], ['hold', '保留・返信待ち'], ['owner', '次の販売方法・オーナー判断'], ['relist_planned','写真撮り直し・出品待ち'], ['inspect', '販売状態・いいね確認'], ['wait', '期限待ち'], ['sale_closed', 'セール終了済み（次回確認待ち）'], ['sold', '売却記録・他販路の作業不要'], ['stock_empty', '在庫なし（記録済み）'], ['deleted', '削除済み（記録済み）'], ['listing_skipped', '出品スキップ（記録済み）'], ['unlisted', '未出品（記録済み）'], ['reincarnating', '転生出品中（作業終了）']];if (allRows.some((j) => category(j) === 'other')) groups.push(['other', 'その他']);const rank = new Map(groups.map(([key], i) => [key, i]));allRows.sort((a, b) => rank.get(category(a)) - rank.get(category(b)));const filters = el('div', '', $('nav'));filters.className = 'task-filters';const picker = select('作業の種類', groups.map(([key, label]) => [key, label + '（' + (key === 'all' ? allRows.filter((j) => showInAll(j)).length : allRows.filter((j) => category(j) === key).length) + '件）']), filters);picker.value = taskFilter;picker.onchange = async () => {if (JSON.stringify(fields()) !== formBaseline && !confirm('入力途中の内容があります。表示を切り替えますか？')) {picker.value = taskFilter;return;}taskFilter = picker.value;selected = null;editing = null;reviewing = null;$('list').scrollTop = 0;await render();};const rows = allRows.filter((j) => taskFilter === 'all' ? showInAll(j) : category(j) === taskFilter);if (!rows.length) {el('p', 'この種類の作業はありません。記録済みの在庫なしは「在庫なし（記録済み）」で確認できます。', box);return;}for (const j of rows) {const row = button('', () => {selected = j.id;reviewing = null;}, $('list'));const codeLine = el('span', j.code, row);codeLine.style.cssText = 'display:block;font-weight:600;line-height:1.5';const taskLine = el('span', P[j.platform] + ' ／ ' + { reaction:j.blocked?'新規出品・照合待ち':j.rxLabel,pinpoint_choice:'次の販売方法（任意）',owner_pinpoint:'オーナー担当・作業不要', sale_closed: 'セール終了済み', listing_skipped: '出品スキップ（記録済み）', identity_check: '商品情報の確認待ち', identity_retired: '別商品・旧作業終了', reincarnating: '転生出品中（作業終了）', stock_empty: '在庫なし（記録済み）', restore: j.platform === 'yahoo_flea' ? '販売状態確認・価格維持' : j.saleMode === 'request' ? '終了・コメント削除' : '終了・価格復帰', announce: j.pinpointKey && !j.rescheduledSale ? '終了前日告知' : N.endDayNotice(j) ? '本日終了の告知' : '終了前日告知', inspect: j.staffPick?'ピンポイント・販売確認':j.platform === 'yahoo_flea' ? '販売状態・価格確認' : '状態・いいね確認', price: j.priceAlignKind==='rakuma-return'?'下がりすぎた価格を戻す':j.priceAlignKind==='yahoo-match'?(j.priceAlignBasis?.mercariCurrent===null?'Shopsの販売価格へ合わせる':'安い方の販売価格へ合わせる'):j.priceAlignKind==='yahoo-trim'?'2回目・端数調整':'次回値下げ', staff_expired:'開始期間終了・中断確認', sale: j.staffPick?'ピンポイント開始':'セール開始', list: P[j.platform] + '新規出品', wait: '期限待ち', relist_planned:'写真撮り直し・出品待ち', owner: N.postSaleReview(j) ? '次の販売方法を選ぶ' : 'オーナー判断', sold: '売却記録済み・スタッフ作業終了', sold_elsewhere: '他販路で売却済み・作業不要', hold: j.replyWaiting ? 'オーナー返信待ち' : '保留', deleted: '削除済み（記録済み）', unlisted: '未出品（記録済み）' }[j.task], row);taskLine.style.cssText = 'display:block;font-size:14px;line-height:1.5;margin-top:4px;overflow-wrap:anywhere';}const j = rows.find((j) => j.id === selected) || rows.find((j) => ['restore', 'announce', 'price', 'sale', 'list', 'inspect'].includes(j.task)) || rows[0];if (!j) return;selected = j.id;Array.from($('list').children).forEach((b, i) => {b.setAttribute('aria-current', rows[i].id === j.id ? 'true' : 'false');b.classList.toggle('reply-waiting', !!rows[i].replyPriority);b.classList.toggle('manual-added', !!rows[i].ownerPriority || manualIds.has(rows[i].id) && !s.firstProcessed.includes(rows[i].id));});el('h2', j.code + '／' + P[j.platform], box);const conflict=showCross(s,j,box);if(j.rx){delete box.dataset.saleContext;rx.show(box,j.rx,j.blocked,conflict);document.dispatchEvent(new Event('ry132-sale-context-ready'));return}if(progressPanel(s,j,box))return;
    if(j.staffDeferred){el('p',N.date(Date.parse(j.dueAt))>N.pickThrough(s,j)?'今回は作業不要です。':'セールの待機中です。'+displayDate(j.dueAt)+' 以降に作業一覧に戻ります。価格変更・投稿は不要です。',box);return;}
    if(j.task==='staff_expired'){el('p','開始期間を過ぎました。新しい値下げや投稿は不要です。',box);return;}
    if(j.staffPick&&['inspect','sale'].includes(j.task))el('strong','ピンポイント対象 '+(j.staffPick.index+1)+(j.staffPick.through?'　開始期限 '+j.staffPick.through:'')+'　販売中・商談なし・セールコメントなしを確認。違う場合は保留してください。',box);
    if(j.ownerNext&&['price','sale'].includes(j.task)){button('販売方法を選び直す',async()=>{await apply({op:'owner_choice_cancel',itemId:j.id});selected=j.id;taskFilter=filterFor(currentState().items.find(k=>k.id===j.id));},box);}if (['price', 'sale', 'list'].includes(j.task) && editing !== j.id&&!j.ownerNext) {const back = button('← 入力に戻る', () => {editing = j.id;selected = j.id;}, box);back.className = 'input-back';}el('p', j.title, box);if(j.task==='owner_pinpoint'){el('strong','オーナーが最後まで担当します。この商品は作業不要です。',box);return;}if (j.task === 'identity_check') {identityBlockedSelection = true;renderIdentityReview(s, j, box);return;}if (j.identityRetired) {identityBlockedSelection = true;el('p', 'オーナー確認により、別商品の旧作業として終了しました。価格・URL・セール回数を新商品へ引き継ぎません。', box);return;}if (j.identityCorrection) {el('p', '商品情報を訂正済み：' + j.identityCorrection.fromCode + ' → ' + j.code + '。価格・作業履歴は保持しています。', box).className = 'notice';if (j.task === 'hold' && /管理番号/.test(j.reason || '') && /商品名/.test(j.reason || '') && /違|不一致/.test(j.reason || '')) {const record = N.statusRecord(s, j.id);if (record && record.after.length === 1) {el('p', '商品情報の食い違いは修正済みです。商品ページを確認して、この保留から作業を再開できます。', box);button('商品情報を確認して保留を解除・再開', async () => {await apply({ op: 'correct_status', itemId: j.id, targetEventId: record.eventId, confirmed: true });await save({ ...data, pendingSoldReport: null });taskFilter = 'all';selected = j.id;editing = null;reviewing = null;msg = '保留を解除しました。現在の商品情報で作業を再開してください。';}, box);}}}link('Shopsの商品管理画面を開く', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(j.productId), box);const original = data.file.items.find((x) => x.id === j.id) || j;const age = el('strong', (j.historyRef === 'owner-pinpoint' ? 'セール開始' : j.dateBasis === 'shops' ? 'Shops登録' : '出品') + 'から ' + Math.max(0, Math.floor((Date.now() - Date.parse(j.dateBasis === 'shops' ? original.listedAt : j.listedAt)) / 86400000)) + '日', box);if (!j.staffPick && !j.pinpointKey && j.listedAt !== original.listedAt) el('p', P[j.platform] + '出品から ' + Math.max(0, Math.floor((Date.now() - Date.parse(j.listedAt)) / 86400000)) + '日／次回確認 ' + displayDate(j.dueAt), box);if(j.task==='pinpoint_choice'||j.pinpointKey&&['sold','sold_elsewhere'].includes(j.task))age.remove();else age.setAttribute('style', 'display:block;font-size:20px;color:#ffd48c;margin:8px 0');if (j.stage === 'active' || !j.staffPick && !j.pinpointKey && j.round > 0 && j.listedAt === original.listedAt) el('p', j.stage === 'active' ? 'セール終了 ' + SaleTiming.endInfo(j.endAt).label : '次回確認 ' + displayDate(j.dueAt), box);if(N.quietWait(j,listTime)){
      if(j.stage==='active'&&!j.pinpointKey)el('p','再告知は不要です。セール終了後に元値へ戻し、コメントを削除してください。',box);
      else if(!j.pinpointKey&&!j.round)el('p','次回確認 '+displayDate(j.dueAt),box);
    }if (j.pinpointKey && j.stage === 'active' && j.task === 'wait') {el('p', 'セール中 ' + j.salePrice.toLocaleString() + '円 ／ 終了後に戻す元値 ' + j.normalPrice.toLocaleString() + '円', box);el('p', '終了前日の告知と終了後の価格復帰・コメント削除が必要なときだけお知らせします。', box);}if(j.task==='pinpoint_choice')el('p','前回のセールは終了済みです。次の作業は好きなときに選べます。',box);
    else if (j.reason && j.task !== 'sale_closed') el('p', N.postSaleReview(j) ? '前回のセールは終了済みです。次の販売方法または売却済みを選べます。' : j.reason, box);if (j.url) productPageLink(j, box, '登録済みの' + P[j.platform] + '商品ページ ↗');
    if (j.platform === 'yahoo_flea' && ['wait', 'price', 'active'].includes(j.stage) && N.urlOK(j.url, j.platform)) {
      el('small', '登録済みページを開いて商品がなければ削除済みとして記録。通信エラーの場合は押さないでください。', box).className = 'action-note';
      button('削除済みを記録して次へ', async () => {await apply({op: 'hold', flowVersion: 34, itemId: j.id, saleState: 'listing_deleted', confirmed: true, url: j.url, reason: '登録済みYahoo!フリマ商品ページに商品がありません', pageEvidence: {status: 'page', url: j.url}});msg = j.code + '：削除済みを記録しました。個別報告は不要です。間違えた場合は「直前の記録を取り消して戻る」。';}, box);
    }
{const searches = { mercari: 'https://jp.mercari.com/search?keyword=', rakuma: 'https://fril.jp/s?query=', yahoo_flea: 'https://paypayfleamarket.yahoo.co.jp/search/' };const searchButtons = el('div', '', box);searchButtons.className = 'search-buttons';link('管理番号で検索', searches[j.platform] + encodeURIComponent(j.code), searchButtons).className = 'search-button';const titleText = j.title || '',shortText = titleText.slice(0, 40),space = shortText.lastIndexOf(' '),searchTitle = ['mercari', 'rakuma'].includes(j.platform) ? space > 0 ? shortText.slice(0, space) : shortText : titleText;link('商品名で検索', searches[j.platform] + encodeURIComponent(searchTitle), searchButtons).className = 'search-button';}
    if(j.task==='pinpoint_choice'&&data.file.assignee==='OWNER'){
      renderOwnerChoice(j,box);
      button('今は決めずに戻る',()=>{selected=null;reviewing=null;taskFilter='all';},box);
      if(j.stage==='owner'){const more=el('details','',box);el('summary','その他の販売状態を記録する',more);renderOwnerStatus(j,more);}
      return;
    }
    if(j.task==='sale_closed'){el('h3','今回のセールは終了しました',box);el('p','価格復帰・コメント削除を記録済みです。今の追加作業はありません。',box);el('p','次回確認：'+displayDate(j.dueAt)+'。その日まで今日の作業一覧には出しません。',box);button('次の商品へ',()=>{taskFilter='all';selected=null;reviewing=null;},box);return;}
    if (['deleted', 'listing_skipped', 'stock_empty', 'sold', 'sold_elsewhere', 'hold', 'unlisted', 'reincarnating', 'owner'].includes(j.task)) {const record = N.statusRecord(s, j.id);const correction = el('details', '', box);if(j.deletedListing)correction.open=true;el('summary', '間違った記録を訂正する', correction);if (record) {el('p', displayDate(record.at) + '／' + (record.assignee === 'OWNER' ? 'オーナー' : record.assignee + 'さん') + 'の記録。対象：' + record.after.map((k) => P[k.platform]).join('・'), correction);el('p', 'この記録だけを取り消し、記録前の状態へ戻します。他の商品・価格変更の実績は変更しません。販売サイトの在庫や価格は変更されません。', correction);button('この記録を取り消して元に戻す', async () => {await apply({ op: 'correct_status', itemId: j.id, targetEventId: record.eventId, confirmed: true });await save({ ...data, pendingSoldReport: null });taskFilter = filterFor(currentState().items.find(k=>k.id===j.id));selected = j.id;editing = null;reviewing = null;msg = '誤記録を取り消し、元の状態へ戻しました。訂正履歴も保存済みです。';}, correction);} else el('p', '後続の変更があるため、この画面からは取り消せません。最新の結果JSONで履歴を確認してください。', correction);}if (j.deletedListing) {el('p', 'Yahoo!フリマは削除済みとして記録しました。値下げ・新規出品の対象から外しています。', box);link('削除を確認した登録済みURL', j.deletedListing.url, box);el('p', '記録日時：' + displayDate(j.deletedListing.at), box);return;}if (['sold', 'sold_elsewhere'].includes(j.task)) {const source=N.soldSource(s,j);el('h3', j.task==='sold'?'売却記録済み・スタッフ作業終了':'他販路で売却済み・この販路の作業不要',box);el('p','売却を確認した販路：'+(N.soldChannels[source.soldVia]||P[source.platform]),box);if(source.url&&(!source.soldVia||source.soldVia===source.platform))link('売却済みの商品ページ',source.url,box);el('p','スタッフは売却を記録すれば終了です。個別報告は不要です。同じ商品の他販路は確認・値下げ・セール終了処理・新規出品を行いません。',box);if(data.file.assignee==='OWNER'||owner){el('h3','オーナーの確認事項',box);el('p','Shopsの在庫・他販路の出品停止が済んでいれば追加対応は不要です。未対応の場合のみ対応してください。この記録だけでは販売サイトの在庫や出品は変わりません。',box);for(const k of s.items.filter(k=>k.productId===j.productId&&k.id!==source.id&&k.url))link(P[k.platform]+'の登録済み商品ページ',k.url,box);}button('次の作業へ',()=>{taskFilter='all';selected=null;reviewing=null;},box);return;}if (j.task === 'listing_skipped') {el('h3', 'Yahoo!フリマへの出品をスキップしました', box);el('p', j.listingSkipped.reason, box);el('p', '担当：' + (j.listingSkipped.assignee === 'OWNER' ? 'オーナー' : j.listingSkipped.assignee + 'さん') + ' ／ 記録日時：' + displayDate(j.listingSkipped.at), box);el('p', 'この商品のYahoo!フリマへの新規出品は行いません。', box);button('次の作業へ', () => {taskFilter = 'all';selected = null;}, box);return;}if (j.task === 'reincarnating') {el('p', '転生出品中として記録済みです。この商品の旧出品の作業は終了しています。', box);button('次の作業へ', () => {taskFilter = 'all';selected = null;}, box);return;}if(j.task==='relist_planned'){
 el('h3','写真撮り直し・転生出品の予定',box);
 el('p','写真を撮り直す → 商品名・説明を見直す → 出品する。まだ実施済みではありません。',box);
 button('転生出品に着手したことを記録',async()=>{await apply({op:'reincarnating',itemId:j.id,confirmed:true});selected=null;taskFilter='all';},box);
 button('別の販売方法を選ぶ',async()=>{await apply({op:'owner_choice_cancel',itemId:j.id});selected=j.id;taskFilter=filterFor(currentState().items.find(k=>k.id===j.id));},box);return;
}
if (j.task === 'stock_empty') {el('p', 'Shopsの数量0を確認・記録済みです。この商品の作業は終了しています。', box);if (j.stockChecks) {for (const line of stockCheckLines(j.stockChecks)) el('p', line, box);if (j.stockChecks.some((r) => ['selling', 'unknown'].includes(r.state))) el('p', '販売中・確認できない販路あり：オーナー確認が必要です。', box);} else el('p', '過去の記録には他販路の確認結果がありません。', box);el('p',j.stockChecks?.some(r=>['selling','unknown'].includes(r.state))?'要確認の一覧にまとめています。個別報告は不要です。':'個別報告は不要です。結果JSONに記録を残しています。',box);button('次の作業へ', () => {taskFilter = 'all';selected = null;reviewing = null;}, box);return;}if (j.task === 'owner' && data.file.assignee === 'OWNER') {if(N.ownerChoiceAvailable(j)){renderOwnerChoice(j,box);const more=el('details','',box);el('summary','売却・在庫なしなどの状態を記録する',more);renderOwnerStatus(j,more);}else renderOwnerStatus(j,box);}if (j.replyWaiting) {el('h3', 'オーナー返信待ち', box);copy(soldReport(j.id, 'hold', j.reason, j.url || '', 'owner_reply_wait'), box, 'Chatworkの報告文をコピー', '報告文を見る');el('p', 'コピーした文をChatworkで送信してください。', box);if (!j.replyReported) button('Chatworkで報告したことを記録', async () => await apply({ op: 'reply_report', itemId: j.id, confirmed: true }), box);else {el('p', '報告済みです。返信を確認したら再開してください。', box);const reply = input('オーナーからの返信内容', 'text', box);button('返信を確認して作業を再開', async () => {
       if(!reply.value.trim())throw Error('オーナーからの返信内容を入力してください。');
       if(pendingWork(j)&&!confirm('オーナーの返信で保留理由が解消し、商談中でないことを確認しましたか？\n未解決の場合はキャンセルしてください。'))return;
       await apply({ op: 'reply_resume', itemId: j.id, reason: reply.value, confirmed: true });
     }, box);}return;}if (j.replyInstruction) el('p', 'オーナーの指示：' + j.replyInstruction, box);
    if (reviewing === j.id) {el('h3', '記録済みの作業を確認・訂正', box);el('p', '入力記録の訂正です。販売サイトの価格は自動変更されません。作業件数は増えません。', box);const last = j.lastCompleted;if (last && j.lastEventId === last.id) {const amount = input('記録した実施価格', 'number', box),address = input(j.platform === 'yahoo_flea' && last.kind === 'list' ? '商品URL' : '商品URL（任意）', 'url', box);amount.value = last.price;amount.onclick = () => amount.select();address.value = last.url;button('訂正を保存（件数は増えません）', async () => {const price = Number(amount.value),url = address.value.trim();if (price === last.price && url === last.url) {msg = '変更はありません。件数も変わりません。';return;}await apply({ op: 'correct', itemId: j.id, targetEventId: last.id, price, url, confirmed: true });msg = '訂正を保存しました。作業件数は増えていません。終了時に結果JSONを提出してください。';}, box);} else el('p', 'この記録の後に別の作業があります。ここでは確認のみできます。', box);button('作業を続ける', () => {reviewing = null;selected = null;taskFilter='all';}, box);return;}
    if (editing === j.id && ['price', 'sale', 'list'].includes(j.task)) j.task = 'inspect';if (j.task === 'inspect') {
      const saleState = select('販売状態', [['', '選んでください'], ['selling', '販売中（セールコメントなし）'], ['missing', '商品が見つからない'], ...(j.platform === 'yahoo_flea' ? [['listing_limit', '未出品・出品上限'], ['listing_skip', '出品をスキップ']] : []), ['sale', 'セール中（継続・予定を引継ぐ）'], ['old_sale', '古いセールを終了して次へ'], ['relisting', '再出品・掲載終了のコメントあり'], ['sold', 'この販路で売却済み'], ['shops_empty', 'Shops在庫なし'], ['reincarnating', '転生出品中'], ['unknown', '判断できない（オーナーへ相談）']].filter((x) => !j.staffPick && j.platform !== 'yahoo_flea' || !['sale', 'old_sale', 'relisting'].includes(x[0])).map((x) => j.platform === 'yahoo_flea' && x[0] === 'selling' ? ['selling', '販売中'] : x), box);
      const catalog = s.csv?.catalog?.find((c) => c.shopItemId === j.productId),threshold = N.saleThreshold(catalog),lowBand = threshold === 2 ? '0-1' : '0-2',highBand = threshold + '+',bandOf = (n) => n >= threshold ? highBand : lowBand;
      const fields = el('div', '', box),p = input('現在価格', 'number', fields),likes = select('いいね数', [['', '選んでください'], [lowBand, '0～' + (threshold - 1) + '件'], [highBand, threshold + '件以上']], fields);p.onclick = () => p.select();box.insertBefore(p.parentElement, saleState.parentElement);if (j.platform === 'yahoo_flea') likes.parentElement.hidden = true;likes.hidden = true;const likesToggle = el('button', '', likes.parentElement);likesToggle.type = 'button';likesToggle.className = 'likes-toggle';likesToggle.setAttribute('aria-label', 'いいね数を切り替え');const showLikes = () => {likesToggle.textContent = likes.value === lowBand ? '0～' + (threshold - 1) + '件' : likes.value === highBand ? threshold + '件以上' : '未確認（押して選択）';likesToggle.setAttribute('aria-pressed', String(likes.value === highBand));};likes.onchange = showLikes;likesToggle.onclick = () => {likes.value = likes.value === highBand ? lowBand : highBand;showLikes();updateNext();};el('small', (threshold === 2 ? '#yukiアクセサリー：' : '') + 'いいね' + threshold + '件以上でセール。押すたびに切り替わります', likes.parentElement).className = 'action-note';
      const special = el('div', '', box);special.hidden = true;el('p', '終了日と元値が分かる場合だけ、予定を引き継げます。不明なら保留してください。', special);const saleEnd = input('終了日時', 'datetime-local', special),normalPrice = input('元の価格', 'number', special),saleRound = select('セール回数', [['', '選んでください'], ['1', '1回目'], ['2', '2回目'], ['0', '不明']], special),page = input('セール中の商品URL', 'url', special);page.value = j.url || '';page.parentElement.hidden = true;
      const hint = el('p', j.platform === 'yahoo_flea' ? '販売状態と現在価格を入力して次へ。いいね確認は不要です。' : '販売状態・現在価格・いいね数を入力して次へ。', box);
      const address = input('商品URL（必須）', 'url', box);address.value = j.url || '';box.insertBefore(address.parentElement, p.parentElement);
      const compare = manualMercariForm(s,j,box,saleState);
      const unknownBox = el('div', '', box);unknownBox.hidden = true;const consultation = input('相談内容', 'text', unknownBox);const unknownReason = () => {if (!consultation.value.trim()) throw Error('相談内容を入力してください');return consultation.value.trim();};const next = button('次へ', async () => {const missing = requiredMissing();if (missing.length) throw Error(missing.join('・') + 'を確認してください');const state = saleState.value;if (state === 'listing_skip') {await apply({ op: 'listing_skip', flowVersion: 36, saleState: 'listing_skip', itemId: j.id, confirmed: true, reason: '担当者判断で今回はYahoo!フリマへの出品を見送り' });selected = null;editing = null;limitItem = null;taskFilter = 'all';msg = j.code + ' のYahoo!フリマへの出品をスキップして保存しました。';return;}if (state === 'listing_limit') {
          if (!confirm(j.code + ' がYahoo!フリマで未出品で、出品数が上限に達していることを確認しましたか？')) return;
          await apply({ op: 'inspect', itemId: j.id, flowVersion: 31, saleState: 'missing', duplicateChecked: true, identityConfirmed: true, conflict: false, commentStatus: 'none' });
          selected = j.id;limitItem = j.id;taskFilter = 'all';return;
        }if (['selling', 'sale', 'old_sale', 'relisting', 'sold'].includes(state) && !address.value.trim()) throw Error('商品URLを入力してください');if (state === 'old_sale') {await apply({ op: 'old_sale_next', ...(compare&&j.platform==='rakuma'?{manualMercari:compare.read()}:{}), flowVersion: j.platform === 'yahoo_flea' ? 31 : 28, itemId: j.id, url: address.value.trim(), currentPrice: Number(p.value), likesBand: likes.value, confirmed: true, commentsConfirmed: true });selected = currentState().items.find(k=>k.id===j.id)?.rakumaSkip?null:j.id;taskFilter = 'all';editing = null;await save({ ...data, pendingSoldReport: null });return;}if (state === 'reincarnating') {await apply({ op: 'reincarnating', itemId: j.id, confirmed: true });taskFilter = 'all';selected = null;return;}if (state === 'unknown') return await apply({ op: 'hold', flowVersion: 21, saleState: 'owner_reply_wait', itemId: j.id, reason: unknownReason(), url: address.value.trim() });if (state === 'sold') return await apply({ op: 'sold', flowVersion: 17, itemId: j.id, url: address.value.trim(), confirmed: true });if (state === 'shops_empty') return await apply({ op: 'hold', flowVersion: 17, itemId: j.id, saleState: 'shops_empty', reason: 'Shops在庫なし', confirmed: true });if (state === 'relisting') return await apply({ op: 'inspect', flowVersion: j.platform === 'yahoo_flea' ? 31 : 28, itemId: j.id, saleState: 'relisting', identityConfirmed: true, conflict: false, currentPrice: p.value === '' ? null : Number(p.value), likesBand: likes.value, commentsConfirmed: true, commentStatus: 'none', commentNote: '掲載終了コメント削除済み・セール再開', ...(address.value.trim() ? { url: address.value.trim() } : {}) });if (state === 'sale') {if (!saleEnd.value || !normalPrice.value || !address.value.trim()) return await apply({ op: 'hold', itemId: j.id, reason: '既存セールの終了日時・元値・URLが不明。価格は変更していません。' });if (saleRound.value === '') throw Error('セール回数を選んでください。不明は最後の選択肢です');return await apply({ op: 'adopt', itemId: j.id, endAt: new Date(saleEnd.value).toISOString(), normalPrice: Number(normalPrice.value), currentPrice: Number(p.value), saleRound: Number(saleRound.value), commentStatus: 'sale', commentNote: '商品ページの既存セールを引継ぎ', identityConfirmed: true, confirmed: true, url: address.value.trim() });}return await apply({ op: 'inspect', flowVersion: j.platform === 'yahoo_flea' ? 31 : 28, itemId: j.id, ...(saleState.value !== 'missing' && address.value.trim() ? { url: address.value.trim() } : {}), ...(state==='selling' && compare ? {manualMercari:compare.read()} : {}), saleState: state, identityConfirmed: true, conflict: false, currentPrice: p.value === '' ? null : Number(p.value), likesBand: likes.value, duplicateChecked: state === 'missing' && ['yahoo_flea', 'rakuma'].includes(j.platform), eligibleConfirmed: true, commentStatus: state === 'unknown' ? 'unknown' : 'none', commentNote: '販売状態の選択による確認' });}, box);
      function requiredMissing() {const v = saleState.value,out = [];if(compare)compare.check(out);if (!v) out.push('販売状態');if (['selling', 'sale', 'old_sale', 'relisting', 'sold'].includes(v)) {try {const u = new URL(address.value),patterns = { mercari: /^https:\/\/jp\.mercari\.com\/item\/m\d+\/?$/, rakuma: /^https:\/\/item\.fril\.jp\/[a-f0-9]{32}\/?$/, yahoo_flea: /^https:\/\/paypayfleamarket\.yahoo\.co\.jp\/item\/[a-zA-Z0-9]+\/?$/ };if (!patterns[j.platform].test(u.origin + u.pathname)) throw Error();} catch {out.push('この販路の商品URL');}}if ((['selling', 'relisting', 'sale'].includes(v) || v === 'old_sale' && ['mercari', 'rakuma'].includes(j.platform)) && (p.value === '' || !Number.isSafeInteger(Number(p.value)) || Number(p.value) < 300)) out.push('現在価格');if (['selling', 'relisting', 'old_sale'].includes(v) && j.platform !== 'yahoo_flea' && ![lowBand, highBand].includes(likes.value)) out.push('いいね数');if (v === 'unknown' && !consultation.value.trim()) out.push('相談内容');return out;}const requiredNote = el('small', '', box);requiredNote.style.cssText = 'display:block;margin:6px 0';box.querySelector('.search-buttons').after(requiredNote);requiredNote.setAttribute('role', 'status');function updateNext() {const v = saleState.value;p.required = ['selling', 'relisting', 'sale'].includes(v) || v === 'old_sale' && ['mercari', 'rakuma'].includes(j.platform);p.parentElement.firstChild.textContent = '現在価格' + (p.required ? '（必須）' : '');saleState.required = true;saleState.parentElement.firstChild.textContent = '販売状態（必須）';likes.required = ['selling', 'relisting', 'old_sale'].includes(v) && j.platform !== 'yahoo_flea';likes.parentElement.firstChild.textContent = 'いいね数' + (likes.required ? '（必須）' : '');consultation.required = v === 'unknown';consultation.parentElement.firstChild.textContent = '相談内容' + (consultation.required ? '（必須）' : '');const m = requiredMissing();next.disabled = fault || m.length > 0;requiredNote.textContent = m.length ? '未入力・要確認：' + m.join('・') : '';}box.addEventListener('input', updateNext);box.addEventListener('change', updateNext);box.querySelector('.search-buttons').append(next);next.classList.add('next-at-search');saleState.onchange = () => {const v = saleState.value;unknownBox.hidden = v !== 'unknown';address.parentElement.hidden = ['missing', 'shops_empty', 'reincarnating', 'listing_limit', 'listing_skip'].includes(v);address.required = ['selling', 'sale', 'old_sale', 'relisting', 'sold'].includes(v);address.parentElement.firstChild.textContent = v === 'sold' ? '売却を確認した商品URL（必須）' : v === 'unknown' ? '商品URL（分かる場合）' : '商品URL（必須）';special.hidden = v !== 'sale';fields.hidden = !['selling', 'sale', 'old_sale', 'relisting'].includes(v);p.parentElement.hidden = fields.hidden;likes.parentElement.hidden = j.platform === 'yahoo_flea' || v === 'sale';next.classList.add('primary-next');next.textContent = v === 'listing_skip' ? '出品スキップを記録して次へ' : v === 'listing_limit' ? 'Shops基準額と上限対応を表示' : v === 'old_sale' ? '古いコメント削除済み・次へ' : v === 'reincarnating' ? '転生出品中を記録・次へ' : v === 'shops_empty' ? '他販路も確認する' : v === 'sold' ? 'この販路で売却済みを記録' : v === 'sale' ? '分かる予定を引継ぎ／不明なら保留' : v === 'missing' && ['yahoo_flea', 'rakuma'].includes(j.platform) ? '次へ：新規出品の案内' : v === 'missing' && j.platform === 'mercari' ? '未出品を記録・次へ' : v === 'unknown' ? '相談内容を記録・報告文を表示' : v === 'relisting' ? '掲載終了コメントを削除済み・セールへ' : v === 'missing' ? '保留して次へ' : '次へ';hint.textContent = v === 'listing_skip' ? '今回はYahoo!フリマへ出品しない商品です。上のボタンでスキップを記録して次の商品へ進みます。' : v === 'listing_limit' ? '未出品を確認して次へ。Shopsのセール前価格が1万円以下はスキップ。1万円を超える商品は、出品を見送るか、枠を空けて出品するか選べます。' : v === 'old_sale' ? j.platform==='rakuma'?'古いセールコメントを削除し、現在価格といいね数を入力してください。次へ進むと、価格を維持する場合はそのまま次の商品に移ります。':'古いセールコメントを削除し、この販路で今表示されている価格を入力してください。いいね' + threshold + '件以上はセール、未満は通常5％値下げです。価格は最終価格へ1回だけ変更します。' : v === 'reincarnating' ? '写真撮り直し・出品依頼中と確認した商品です。同じ商品の全販路を作業終了にします。' : v === 'shops_empty' ? 'Shopsの商品管理画面で数量0を確認してください。' : v === 'sold' ? 'この販路で売れた商品のURLを入力してください。別の販路で売れた場合は、Shopsの数量0を確認して「Shops在庫なし」を選んでください。' : v === 'relisting' ? '商品ページの再出品・掲載終了コメントを削除し、現在価格を入力してください。削除後、下のボタンでセールへ進みます。' : v === 'selling' ? '' : v === 'missing' && ['yahoo_flea', 'rakuma'].includes(j.platform) ? '未出品を確認したら、上の「次へ：新規出品の案内」を押してください。Shopsへのリンクと出品価格が表示されます。' : v === 'sale' ? 'セール中の商品へ重ねて値下げしません。' : '販売先で確認した状態を記録します。';updateNext();};
      const pasteLabel = el('label', '拡張機能からまとめて貼り付け', box),pasteArea = el('textarea', '', pasteLabel);pasteArea.setAttribute('aria-label', '拡張機能からまとめて貼り付け');pasteArea.placeholder = 'ここに Ctrl+V（1回）';box.insertBefore(pasteLabel, address.parentElement);pasteArea.addEventListener('paste', async (e) => {e.preventDefault();try {const text = e.clipboardData.getData('text/plain');if (text.length > 12000) throw Error('貼り付けデータが大きすぎます');const v = JSON.parse(text);if (v.format !== 'ry132-capture-v1') throw Error('拡張の「まとめてコピー」を使ってください');if (v.code !== j.code && !(v.photoConfirmed === true && v.expectedCode === j.code)) throw Error('コピー内容の商品：' + v.code + '／選択中の商品：' + j.code + '。コピーが古い場合は商品画面でまとめてコピーし直してください');if (v.platform !== j.platform) throw Error('販路が違います。' + P[v.platform] + 'の作業を選んでください');const u = new URL(v.url),hosts = { mercari: 'jp.mercari.com', rakuma: 'item.fril.jp', yahoo_flea: 'paypayfleamarket.yahoo.co.jp' };if (u.protocol !== 'https:' || u.hostname !== hosts[j.platform] || u.username || u.password) throw Error('商品URLを確認してください');if (!Number.isSafeInteger(v.price) || v.price < 300 || !Number.isInteger(v.likes) || v.likes < 0) throw Error('価格・いいね数を確認してください');if(j.staffPick&&['sale','old_sale','relisting'].includes(v.state))throw Error('既存のコメントがあります。追加投稿・値下げをせず保留してください。');if (![...saleState.options].some((o) => o.value === v.state) || !v.state) throw Error('販売状態を確認してください');const capture = N.captureEvent(j, v, Date.now());const lastCapture = [...data.events].reverse().find((e) => e.op === 'capture' && e.itemId === j.id);if (JSON.stringify(lastCapture?.capture) !== JSON.stringify(capture.capture)) await save({ ...data, events: N.append(data.file, data.events, capture, Date.now()), submitted: false });address.value = v.url;p.value = String(v.price);likes.value = bandOf(v.likes);saleState.value = v.state;saleState.onchange();showLikes();pasteArea.value = '反映済み：' + v.code + '／' + P[v.platform];} catch (err) {pasteArea.value = err.message;}});
      saleState.value = 'selling';likes.value = '';showLikes();saleState.onchange();
      if(editing===j.id){
        const prior=N.planInput(data.file,data.events,j);
        if(prior){
          saleState.value=prior.op==='old_sale_next'?'old_sale':prior.saleState;
          p.value=prior.currentPrice??'';
          likes.value=Number.isSafeInteger(prior.likes)?bandOf(prior.likes):[lowBand,highBand].includes(prior.likesBand)?prior.likesBand:'';
          if(prior.url)address.value=prior.url;
          compare?.restore(N.sharedMercari(s,j,Date.now(),data.events,data.file)?.value);
        }else{
          saleState.value='';p.value='';likes.value='';
          el('p','今回の入力記録を特定できません。商品ページを確認して再入力してください。',box).className='notice';
        }
        saleState.onchange();showLikes();updateNext();p.focus();
      }}
    if (['price', 'sale', 'list'].includes(j.task)&&!reviewRakumaPlan(s,j,box)) {if (j.task === 'list' && j.platform === 'yahoo_flea') {if (N.yahooCapacityPrice(s, j, Date.now()) <= N.YAHOO_SKIP_PRICE) {
          el('p', 'Shopsのセール前価格が1万円以下のため、Yahoo!フリマの新規出品はスキップします。', box);
          button('新規出品をスキップして次へ', async () => {await apply({ op: 'listing_price_skip', flowVersion: 31, itemId: j.id, confirmed: true });selected = null;taskFilter = 'all';}, box);return;
        }
      }if (j.task!=='list'&&j.oldSaleBasis) el('p', '古いコメント削除済み。Shops基準 ' + j.oldSaleBasis.toLocaleString() + '円 → 最終価格 ' + j.target.toLocaleString() + '円。実際の価格変更は最終価格へ1回だけです。', box);el('h3', j.task === 'price' ? j.priceAlignKind==='rakuma-return'?'下がりすぎた価格を戻します':j.priceAlignKind==='yahoo-match'?(j.priceAlignBasis?.mercariCurrent===null?'Shopsの販売価格へ合わせます':'メルカリ・Shopsの安い方へ合わせます'):j.priceAlignKind==='yahoo-trim'?'2回目：端数だけ値下げします':'5％値下げ' : j.task === 'sale' ? j.saleMode === 'request' ? '値下げ依頼受付セール' : 'セール開始' : P[j.platform] + 'へ新規出品', box);if (j.task === 'list') {if (j.platform === 'yahoo_flea') {el('p', '人気や優先度を見て、今回は出品しない場合はスキップできます。', box);button('Yahoo!フリマへの出品をスキップ', async () => {await apply({ op: 'listing_skip', flowVersion: 35, itemId: j.id, confirmed: true, reason: '担当者判断で今回はYahoo!フリマへの出品を見送り' });selected = null;editing = null;limitItem = null;taskFilter = 'all';msg = j.code + ' のYahoo!フリマへの出品をスキップして保存しました。';}, box);}const open = link('Shopsの商品情報を開く', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(j.productId), box);open.dataset.openStep = '1';open.classList.add('listing-open');open.onclick = () => {open.dataset.opened = '1';guideSteps();};}if (j.task === 'list' && j.platform === 'yahoo_flea') {
        yahooLimitPanel(s, j, box);
        el('p', '商品名の候補は、商品に合うものをクリックしてハッシュタグを追加。その後、下の商品名で上書きします。', box);
        const title = Array.from(j.title || '').slice(0, 65).join('');
        copy(title, box, '商品名をコピー（' + Array.from(title).length + '/65文字）', 'コピーする商品名を見る');
        copy(N.listingMetadata(s, j).brand, box, 'ブランドをコピー：' + N.listingMetadata(s, j).brand, null);
        el('p', 'カテゴリーは実際の商品に合わせて設定してください。ブランド・タグはShops CSVを優先し、不明な場合は既定値を表示します。', box);
        copy(N.listingMetadata(s, j).hashtags, box, 'ハッシュタグをコピー', null);
        el('p', 'ハッシュタグ欄へ追加。発送元を大阪府にして、下の金額を入力します。', box);
      }if (j.task === 'list' && j.platform === 'rakuma') copy(N.listingMetadata(s, j).brand, box, 'ブランドをコピー：' + N.listingMetadata(s, j).brand, null);if (j.task === 'sale' && j.platform === 'rakuma') {el('p', '先に商品ページでコメントを投稿し、その後に価格を変更してください。', box);copy(commentText(j, 'sale'), box, 'セール開始コメントをコピー');}if(j.task==='price'&&j.priceAlignKind){
 const r=j.priceAlignBasis,m=j.priceAlignKind==='rakuma-return'?r.mercariNormal:r.mercariCurrent,sh=j.priceAlignKind==='rakuma-return'?r.shopsNormal:r.shopsCurrent;
 el('strong',j.before.toLocaleString()+'円 → '+j.target.toLocaleString()+'円',box).className='price';
 el('p','メルカリ '+(m===null?'未出品':m.toLocaleString()+'円')+' ／ Shops '+sh.toLocaleString()+'円'+(j.priceAlignKind==='rakuma-return'?'（セール前の通常価格）':'（セール価格を含む販売価格）'),box);
 el('p',j.priceAlignKind==='rakuma-return'?(m===null?'Shopsの通常価格':'安い方の通常価格')+'より5％以上安くなっているため戻します。コメントの投稿は不要です。':j.priceAlignKind==='yahoo-trim'?'比較先と同額以下のため、現在価格の千円未満を切り捨てます。端数がない場合は100円引きです。':(m===null?'Shopsの販売価格':'その時点で安い方の価格')+'へ合わせます。ここからさらに5％は引きません。',box);
}
if(j.ownerNext)el('p','オーナーが選んだ今回の作業です。実施後に記録してください。',box);if (['price','sale'].includes(j.task)&&['appeal-v1', 'percent-accessory-v1'].includes(j.salePolicy)) {el('p', '実施直前 ' + j.before.toLocaleString() + '円 → ' + j.target.toLocaleString() + '円（' + (j.before - j.target).toLocaleString() + '円値下げ）', box);if (j.task === 'price') el('p', j.salePolicy === 'appeal-v1' ? 'いいね0件：500円の通常値下げを1回。コメントは不要です。5日後に反応を確認します。' : '通常5％値下げ（100円単位で切り捨て）。コメントは不要です。5日後に反応を確認します。', box);}copy(String(j.target), box, '金額 ' + j.target.toLocaleString() + '円をコピー');if (j.task === 'sale') {el('p', j.saleMode === 'request' ? 'Shops価格へ変更して値下げ依頼を受付。3日目24時にコメント削除のみ。価格は戻しません。購入希望・値下げ依頼への返信と価格変更はすべてオーナーが行います。対応待ちに気づいたら、下の報告文をコピーしてChatworkで報告してください。' : '3日目24時まで。終了時は ' + j.before + '円へ戻します。', box);if (j.platform !== 'yahoo_flea' && j.platform !== 'rakuma') copy(commentText(j, 'sale'), box, 'セール開始コメントをコピー');}if (j.task === 'list') el('p', j.platform === 'yahoo_flea' ? '出品後、商品URLを入力して実施済みを記録してください。URLは次回その商品を直接開くために使います。' : '出品後、実施済みを記録してください。商品URLは任意です。', box);const url = j.task === 'list' ? input(j.platform === 'yahoo_flea' ? '商品URL' : '出品した商品URL（任意）', 'url', box) : null;if (url) {url.value = '';url.dataset.lateUrl = '1';}button(j.task === 'sale' && j.platform !== 'yahoo_flea' ? '価格変更・コメント投稿済みを記録' : '実施済みを記録', async () => await apply({ op: 'execute', flowVersion: j.platform === 'yahoo_flea' ? 31 : j.planVersion >= 28 ? 28 : j.planVersion >= 26 ? 26 : 25, itemId: j.id, price: j.target, confirmed: true, commentsConfirmed: true, ...(url ? { url: url.value } : {}) }), box);}
    if (!s.staffBatch && !j.staffPick && j.stage === 'active' && ['mercari', 'rakuma'].includes(j.platform) && Date.parse(j.endAt) <= Date.now()) {const endNotice = SaleTiming.notice(j.endAt, Date.now()),expired = el('p', endNotice.text, box);el('p', j.task === 'restore' ? '今回は終了処理です。コメントの再投稿は不要です。延長する場合だけ、下の欄を開いてください。' : '延長する場合だけ、下の欄を開いてください。', box);expired.style.cssText = endNotice.warning ? 'color:#ff8a8a;font-weight:bold' : 'font-weight:bold';const change = el('details', '', box);el('summary', 'セール期間を延長する', change);el('p', '延長する場合だけ操作してください。価格はそのままです。①終了日を選んで保存 → ②古いコメントを削除 → ③新しいコメントを投稿して記録。', change);const endDate = input('延長後の終了日（24時まで）', 'date', change);endDate.min = N.date(Date.now());const endMs = Date.parse(j.endAt),nowMs = Date.now();const atMidnight = Number.isFinite(endMs) && new Date(endMs + 9 * 3600000).toISOString().slice(11) === '00:00:00.000Z';endDate.value = endMs <= nowMs || j.task === 'announce' && !j.rescheduledSale ? N.date(nowMs + 86400000) : N.date(endMs - (atMidnight ? 1 : 0));el('small', '延長する場合は明日24時が初期値です。日付は変更できます。保存するまでは現在の予定を変更しません。', change);button('終了日を保存', async () => {if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate.value)) throw Error('終了日を選んでください');const end = new Date(Date.parse(endDate.value + 'T00:00:00+09:00') + 86400000).toISOString();await apply({ op: 'reschedule_sale', itemId: j.id, endAt: end, confirmed: true });selected = j.id;taskFilter = 'all';msg = '終了日と終了後の作業予定を更新しました。次は古いコメントを削除し、新しいコメントを投稿してください。';}, change);}
    if (j.task === 'announce' && j.rescheduledSale) {const deadline = N.date(Date.parse(j.endAt) - 1).replace(/-/g, '/') + ' 24時';el('h3', 'セール終了：' + deadline, box);el('p', 'この日までは価格を維持します。終了後は' + (j.saleMode === 'request' ? 'セールコメントを削除します（価格は戻しません）。' : '元値へ戻し、セールコメントを削除します。'), box);if (j.rescheduledExpired) {const warning = el('p', '期限が過ぎてますので、今回は古いセールコメントを削除して、下のコメントに差し替えてください。', box);warning.style.cssText = 'color:#ff8a8a;font-weight:bold';} else el('p', '変更後の終了日を下のコメントで案内してください。', box);el('p', '価格は維持します。', box);copy(commentText(j, 'notice'), box, '変更後のコメントをコピー');button('投稿済みを記録', async () => await apply({ op: 'announce', flowVersion: 19, itemId: j.id, confirmed: true }), box);}
    if (j.task === 'announce' && j.pinpointKey && !j.rescheduledSale) {const preparedDay=N.date(Date.now()),late=preparedDay>N.pinpointNoticeDate(j);el('p',late?'前日告知は未実施です。案内する場合は本日終了の文面です。終了日時は変更しません。':'明日24時でセール終了です。価格はそのままで、終了前日のコメントを投稿してください。',box);copy(commentText(j,'notice'),box,late?'本日終了の案内をコピー':'終了前日コメントをコピー');button('投稿済みを記録',async()=>{if(N.date(Date.now())!==preparedDay)throw Error('日付が変わりました。再読み込みしてコメントを確認してください');await apply({op:'announce',flowVersion:33,itemId:j.id,confirmed:true});},box);}
    if (j.task === 'announce' && !j.rescheduledSale && !j.pinpointKey && N.endDayNotice(j)) {el('p', '本日24時で終了します。現在の価格を維持し、販売中で商談・価格変更がないことを確認して案内してください。', box);copy(commentText(j, 'notice'), box, '本日終了コメントをコピー');button('投稿済みを記録', async () => await apply({ op: 'announce', flowVersion: 26, itemId: j.id, confirmed: true }), box);}
    if (j.task === 'announce' && !j.rescheduledSale && !j.pinpointKey && !N.endDayNotice(j)) {const preparedDay = N.date(Date.now()),scheduled = N.date(Date.parse(j.originalEndAt || j.endAt) - 86400000 - 1),late = Math.max(0, Math.round((Date.parse(preparedDay) - Date.parse(scheduled)) / 86400000));if (late) {el('p', '前日告知の予定日から ' + late + '日経過しています。', box).className = 'notice';el('p', '告知が予定より遅れています。実際の終了日時を確認してください。', box);}if (Date.parse(j.endAt) > Date.now()) copy(commentText(j, 'notice'), box, late ? '本日終了コメントをコピー' : '終了前日コメントをコピー');if (Date.parse(j.endAt) > Date.now()) button('投稿済みを記録', async () => {if (N.date(Date.now()) !== preparedDay) throw Error('日付が変わりました。再読み込みして本日のコメントを確認してください');await apply({ op: 'announce', flowVersion: 19, itemId: j.id, confirmed: true });}, box);}
    if (j.task === 'restore' && j.saleMode === 'request') {el('h3', '終了処理：コメント削除のみ', box);el('p', 'セールコメントを削除してください。価格は変更しません。新しいコメントの投稿も不要です。売却済みなら下の売却報告を選んでください。', box);button('コメント削除済みを記録', async () => await apply({ op: 'restore', flowVersion: 17, itemId: j.id, saleState: 'selling', identityConfirmed: true, confirmed: true, commentsConfirmed: true }), box);}
    if (j.task === 'restore' && j.platform === 'yahoo_flea') {el('p', '旧セール期間終了。価格は戻しません。販売状態を確認して記録してください。', box);button('販売中を確認・価格を維持', async () => await apply({ op: 'restore', flowVersion: 17, itemId: j.id, saleState: 'selling', identityConfirmed: true, confirmed: true }), box);}
    if (j.task === 'restore' && j.platform !== 'yahoo_flea' && j.saleMode !== 'request') {
      el('h3', '終了処理｜元値に戻してセールコメントを削除', box);
      const known = Number.isSafeInteger(j.salePrice) && j.salePrice >= 300 && Number.isSafeInteger(j.normalPrice) && j.normalPrice >= 300;
      el('p', known ? '今回のセール価格 ' + j.salePrice.toLocaleString() + '円 → 戻す元値 ' + j.normalPrice.toLocaleString() + '円' : '今回のセール価格・元値が確認できません。価格を変えずに保留してください。', box);
      if (known) el('p', '販売中で、現在価格がセール価格と同じなら、下の元値をコピーして商品ページで価格を戻してください。', box);
      const warning = el('p', '価格が違う・商談中・判断できない場合は、価格もコメントも変更せず保留してください。売却済みは下の「保留・売却の報告」から記録します。', box);warning.className = 'notice';
      const actions = el('div', '', box);actions.className='restore-actions';
      if (known) copy(String(j.normalPrice), actions, '元値 ' + j.normalPrice.toLocaleString() + '円をコピー');
      if (known) el('p', '自分のセールコメントだけを削除してください。すでにコメントがなければ、価格を戻したら記録できます。', actions);
      const ready = () => known;
      button('価格復帰・コメント削除済みを記録', async () => {if (!ready()) throw Error('今回のセール価格・元値が確認できません');await apply({ op: 'restore', flowVersion: 27, itemId: j.id, price: j.normalPrice, currentPrice: j.salePrice, conflict: false, saleState: 'selling', identityConfirmed: true, confirmed: true, commentsConfirmed: true });}, actions, true);
      for (const b of actions.querySelectorAll('button')) b.disabled = !ready() || fault;
      button(data.file.assignee === 'OWNER' ? '価格を戻さず保留' : '価格を戻さず保留・オーナーへ報告', async () => await apply({ op: 'hold', flowVersion: 20, itemId: j.id, reason: '終了前確認：価格変更・商談中、または状態未確認。価格とコメントは変更していません。', url: j.url || '' }), box);
    }
    if (['price', 'sale', 'announce', 'restore'].includes(j.task)) {let urlBox = box;if (j.url) {urlBox = el('details', '', box);el('summary', 'URLを訂正する場合はこちら', urlBox);}const address = input(j.platform === 'yahoo_flea' ? '商品URL' : '商品URL（任意）', 'url', urlBox);address.value = j.url || '';address.dataset.lateUrl = '1';el('small', '実施済みの記録と一緒に保存されます。', urlBox).className = 'action-note';}
    if (['mercari', 'rakuma'].includes(j.platform) && !['sold', 'owner', 'hold', 'unlisted'].includes(j.stage)) {const pending = el('details', '', box);el('summary', '購入希望・値下げ依頼をオーナーへ報告', pending);el('small', '購入希望・値下げ依頼の対応待ちを確認したら報告してください。同じ管理番号のスタッフ作業を終了します。コメント・価格は変更せず、オーナーへ引き継ぎます。', pending).className = 'action-note';const address = input('対応待ちの商品URL（必須）', 'url', pending);address.value = j.url || '';button('オーナーへの報告を記録してスタッフ作業終了', async () => await apply({ op: 'hold', flowVersion: 18, itemId: j.id, saleState: 'customer_pending', reason: '購入希望・値下げ依頼あり。オーナーへ引継ぎ。', url: address.value.trim(), confirmed: true }), pending);}
    if (!['sold', 'owner', 'hold', 'unlisted'].includes(j.stage)) {const more = el('details', '', box);el('summary', '保留・売却の報告', more);el('p', '別の販路で売れた場合：Shopsの商品管理画面で数量0を確認し、下の「Shops在庫なし・他販路確認へ」を押してください。セール告知は不要です。別販路のURLを売却欄に入れる必要はありません。', more);el('small', '「この販路で売却済み」は、この販路の商品URLを入力して記録すれば終了です。個別報告も同じ商品の他販路の作業も不要です。', more);const soldUrl = input('売却を確認した商品URL（必須）', 'url', more);soldUrl.value = j.url || '';button('この販路で売却済みを記録', async () => await apply({ op: 'sold', flowVersion: 17, itemId: j.id, url: soldUrl.value.trim(), confirmed: true }), more);button('Shops在庫なし・他販路確認へ', async () => await apply({ op: 'hold', flowVersion: 17, itemId: j.id, saleState: 'shops_empty', reason: 'Shops在庫なし', confirmed: true }), more);el('small', 'Shopsの商品管理画面で数量0を確認してください。', more).className = 'action-note';const getPage = reportPageForm(more, j);const reason = holdFields(more, j);button('保留を記録', async () => {let v;const main = box.querySelector('[aria-label="商品URL（必須）"]'),field = box.querySelector('[aria-label="問題が起きた商品ページURL（' + P[j.platform] + '）"]');if (main?.value.trim() && field && (!field.value.trim() || field.value.trim() === (j.url || ''))) field.value = main.value.trim();v = getPage();await apply({ op: 'hold', flowVersion: 32, itemId: j.id, reason: reason(), url: v.status === 'page' ? v.url : '', pageEvidence: v });}, more);}}

  let restoreDraft = null,formBaseline = '';
  function fields() {return Array.from($('detail').querySelectorAll('input[aria-label],select[aria-label],textarea[aria-label]')).map((n) => ({ label: n.getAttribute('aria-label'), value: n.value }));}
  function draftEvents(d) {return Array.isArray(d?.events) ? JSON.stringify(d.events) : d?.events;}
  function snapshot() {return { workDay:data?.csvWorkDay,receipt: data?.file.receiptId, events: data?.events, selected, editing, ending, reviewing, pendingCsv, fields: fields() };}
  async function temporarySave() {guardPanel();const d = snapshot();await save({ ...data, draft: d });restoreDraft = d;msg = '一時保存・読み戻し済み。このパソコンの同じブラウザで続けられます。毎日の最後は「作業終了」から結果JSONを保存・提出してください。';}
  function checkpoint() {return !!data?.draft && draftEvents(data.draft) === JSON.stringify(data.events) && JSON.stringify({ ...data.draft, events: data.events }) === JSON.stringify(snapshot()) && DB.getItem(KEY) === storedRaw;}
  // Visual guidance only: copying never records marketplace execution.
  function guideSteps() {
    const box = $('detail');if (!box) return;
    const steps = Array.from(box.querySelectorAll(':scope > *, :scope > .restore-actions > button')).filter((n) => ['BUTTON', 'A'].includes(n.tagName) && (n.dataset.openStep || n.dataset.copyStep || /^(価格変更・コメント投稿済みを記録|実施済みを記録|投稿済みを記録|コメント削除済みを記録|販売中を確認・価格を維持|価格復帰・コメント削除済みを記録)$/.test(n.dataset.stepLabel || n.textContent)));
    let inActions = false;for (const n of box.children) {if (n.tagName === 'H3') inActions = true;if (inActions && n.tagName === 'P') n.classList.add('action-note');}
    let next = steps.find((n) => !n.dataset.copied && !n.dataset.opened && !n.disabled);
    steps.forEach((b, i) => {if (!b.dataset.stepLabel) b.dataset.stepLabel = b.textContent.replace(/^✓ /, '');b.classList.add('work-step');b.classList.toggle('step-next', b === next);b.classList.toggle('copy-selected', !!(b.dataset.copied || b.dataset.opened));if (b === next) b.setAttribute('aria-current', 'step');else b.removeAttribute('aria-current');b.replaceChildren();const badge = el('small', ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'][i] || String(i + 1), b);badge.className = 'step-number';b.append(document.createTextNode((b.dataset.opened ? '開きました：' : b.dataset.copied ? '✓ ' : b === next ? '次は ' : '') + b.dataset.stepLabel));});
  }
  document.addEventListener('ry132-copy-mark', guideSteps);

  let identitySyncedData = null;
  async function syncConfirmedIdentity() {
    if (!data || fault || data === identitySyncedData || !N.identityCorrection) return;
    const s = currentState(),event = N.identityCorrection(s);
    if (!event) {identitySyncedData = data;return;}
    const before = s.items.find((j) => j.id === event.itemId);
    const events = N.append(data.file, data.events, event, Date.now());
    const after = N.replay(data.file, events).items.find((j) => j.id === event.itemId);
    const updateDraft = (d) => d && draftEvents(d) === JSON.stringify(data.events) ? { ...d, events } : d;
    let report = data.pendingSoldReport;
    if (report?.includes('管理番号：' + before.code) && report.includes(before.title))
    report = report.replace('管理番号：' + before.code, '管理番号：' + after.code).replace(before.title, after.title);
    const draft = updateDraft(data.draft),restored = updateDraft(restoreDraft);
    await save({ ...data, events, draft, pendingSoldReport: report, submitted: false });
    restoreDraft = restored;identitySyncedData = data;
    msg = '確認済みの商品情報を最新CSVに訂正しました。作業履歴は保持しています。';
  }


  const DECISION_KEY = 'ry132_identity_decisions_v1';
  let identityDecisionData = null;
  function decisionRegistry() {const a = JSON.parse(localStorage.getItem(DECISION_KEY) || '[]');if (!Array.isArray(a)) throw Error('商品情報の訂正履歴を読み込めません');return a;}
  function keepDecision(d) {const a = decisionRegistry().filter((x) => x.decisionId !== d.decisionId);a.push(d);const raw = JSON.stringify(a);localStorage.setItem(DECISION_KEY, raw);if (localStorage.getItem(DECISION_KEY) !== raw) throw Error('訂正履歴の保存を確認できません');}
  async function acceptIdentityDecision(d) {
    if (!data || !csvReady()) throw Error('本日のCSVを読み込んでからオーナー確認JSONを読み込んでください');
    const s = currentState();
    if (s.items.some((j) => j.identityDecisionId === d.decisionId)) {keepDecision(d);msg = 'この商品情報の訂正は反映済みです。';return;}
    N.identityValidateDecision(s, d, data.file.assignee);
    await save({ ...data, events: N.append(data.file, data.events, { op: 'identity_resolve', flowVersion: 32, decision: d }, Date.now()), draft: null, submitted: false });
    keepDecision(d);identityDecisionData = data;selected = null;editing = null;reviewing = null;msg = 'オーナー確認を反映しました。訂正履歴を保存しました。';
  }
  async function syncIdentityDecisions() {
    if (!data || fault || data === identityDecisionData || mode === 'owner') return;
    identityDecisionData = data;
    for (const d of decisionRegistry()) {
      if (d.assignee !== data.file.assignee) continue;
      const s = currentState();
      if (s.items.some((j) => j.identityDecisionId === d.decisionId) || !s.items.some((j) => j.productId === d.source?.productId && j.code === d.source?.code && j.title === d.source?.title && !j.identityRetired)) continue;
      try {N.identityValidateDecision(s, d, data.file.assignee);} catch {continue;}
      await save({ ...data, events: N.append(data.file, data.events, { op: 'identity_resolve', flowVersion: 32, decision: d }, Date.now()), draft: null, submitted: false });identityDecisionData = data;
    }
  }
  function reportPageForm(parent, j) {
    const a = input('問題が起きた商品ページURL（' + P[j.platform] + '）', 'url', parent);a.value = j.url || '';
    const missing = input('検索しても商品ページが見つかりません', 'checkbox', parent);missing.setAttribute('data-report-missing', 'true');
    const why = input('ページが見つからない確認結果', 'text', parent);why.setAttribute('data-report-missing-reason', 'true');why.parentElement.hidden = true;
    missing.onchange = () => {a.disabled = missing.checked;why.parentElement.hidden = !missing.checked;};
    return () => N.identityPageEvidence(missing.checked ? { status: 'missing', searched: true, reason: why.value.trim() } : { status: 'page', url: a.value.trim() }, j);
  }
  function issueReport(j, x, v) {
    return ['【商品情報の不一致・確認のお願い】', '担当：' + (data.file.assignee === 'OWNER' ? 'オーナー' : data.file.assignee + 'さん'), '確認した販路：' + P[j.platform], 'ツールの管理番号：' + j.code, 'ツールの商品名：' + j.title, '検知内容：' + x.reason, '現在のCSV：', ...(x.candidates.length ? x.candidates.map((c) => c.code + '／' + c.title + '／Shops ID：' + c.productId + (c.descriptionCodes?.length ? '／説明文の管理番号：' + c.descriptionCodes.join('・') : '')) : ['該当する商品ID・管理番号なし']), N.identityEvidenceText(v, j), '元のShops管理画面：https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(j.productId), ...x.candidates.filter((c) => c.productId !== j.productId).map((c) => '現在のCSVのShops管理画面：https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(c.productId)), '価格・コメントは変更せず、この商品だけ確認待ちにしています。'].join('\n');
  }
  function manualMercariForm(s,j,box,saleState) {
    const m=N.manualMercariItem(s,j,Date.now());
    if(!m)return null;
    const shared=N.sharedMercari(s,j,Date.now(),data.events,data.file);
    const panel=el(shared?'details':'div','',box);
    let summary;
    if(shared){panel.open=editing===j.id;summary=el('summary','',panel);}
    panel.style.cssText='padding:12px 16px;margin:10px 0;border-left:4px solid #82e4fc;background:#142231';
    el('strong','個人メルカリの出品状況',panel);
    el('p','未出品を確認できたら「未出品（確認済み）」を選んでください。価格の入力は不要です。',panel).className='action-note';
    const direct=N.identityPageURL(m.url,'mercari');
    link(direct?'メルカリの商品を開く ↗':'メルカリで '+j.code+' を検索 ↗',direct?m.url:'https://jp.mercari.com/search?keyword='+encodeURIComponent(j.code),panel).className='search-button';
    const state=select('メルカリの販売状態',[['normal','通常販売'],['sale','セール中'],['unlisted','未出品（確認済み）']],panel);
    const basis=el('p','',panel);basis.className='action-note';
    const unlisted={itemId:m.id,code:j.code,unlisted:true};
    const rakuma=j.platform==='rakuma';
    const refs=N.crossPriceBasis(s,j,Date.now(),40,unlisted);
    const target=rakuma?refs?.normalTarget:refs?.currentTarget;
    const label=rakuma?'Shopsの通常価格（セール前）':'Shopsの現在の販売価格';
    basis.textContent=target?label+' '+target.toLocaleString('ja-JP')+'円を比較に使います。':label+'を確認できません。本日のCSVを読み直してください。';
    const current=input('メルカリの現在価格','text',panel);
    const normal=input('メルカリのセール前価格','text',panel);
    for(const field of [current,normal]){field.inputMode='numeric';field.placeholder='円';}
    el('small','見つからないだけの場合、売却済み・商談中・価格不明の場合は「未出品」を選ばず、保留・売却の報告へ。',panel);
    const amount=field=>{
      const v=field.value.normalize('NFKC').trim().replace(/^¥\s*/,'').replace(/\s*円$/,'');
      if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v))return null;
      const n=Number(v.replaceAll(',',''));return n>=300&&n<=9999999?n:null;
    };
    function read(){
      if(state.value==='unlisted')return unlisted;
      const sale=state.value==='sale',value=amount(current);
      return {itemId:m.id,code:j.code,sale,current:value,normal:sale?amount(normal):value};
    }
    function check(missing){
      panel.hidden=saleState.value!=='selling'&&!(j.platform==='rakuma'&&saleState.value==='old_sale');
      const v=read();
      if(summary){
        const amount=v.unlisted?'未出品・Shops基準':v.current?(v.sale?'セール中 '+v.current.toLocaleString()+'円（通常 '+(v.normal?.toLocaleString()||'未入力')+'円）':v.current.toLocaleString()+'円'):'未入力';
        summary.textContent='個人メルカリ　'+amount+' ／ 本日の確認を反映・変更はこちら';
      }
      basis.hidden=!v.unlisted;
      current.parentElement.hidden=!!v.unlisted;
      normal.parentElement.hidden=!v.sale;
      current.required=!panel.hidden&&!v.unlisted;
      normal.required=!panel.hidden&&!!v.sale;
      if(panel.hidden)return;
      if(v.unlisted){if(!target)missing.push(label+'（CSVを再確認）');return;}
      if(!v.current)missing.push('メルカリの現在価格、または「未出品（確認済み）」');
      if(v.sale&&(!v.normal||v.normal<=v.current))missing.push('メルカリのセール前価格（現在価格より高い金額）');
    }
    function restore(v){
     if(!v||v.itemId!==m.id||v.code!==j.code)return;
     if(v.unlisted===true){state.value='unlisted';current.value=normal.value='';return;}
     state.value=v.sale?'sale':'normal';current.value=String(v.current);normal.value=v.sale?String(v.normal):'';
    }
    if(shared)restore(shared.value);
    return {check,read,restore};
  }
  function productPageLink(j, parent, label) {const row = el('div', '', parent);row.style.cssText = 'margin:10px 0';if (N.identityPageURL(j.url, j.platform)) {const a = link(label, j.url, row);a.className = 'product-direct';return a;}if (j.url) el('p', '登録URLが' + P[j.platform] + 'の商品ページではありません。検索から正しい商品を開き、URLを取り直してください。', row).style.color = '#ffb955';const search = { mercari: 'https://jp.mercari.com/search?keyword=', rakuma: 'https://fril.jp/s?query=', yahoo_flea: 'https://paypayfleamarket.yahoo.co.jp/search/' };return link(P[j.platform] + 'で管理番号を検索 ↗', search[j.platform] + encodeURIComponent(j.code), row);}
  function renderIdentityReview(s, j, parent) {
    const x = N.identityIssue(s, j);if (!x) return;
    el('p', '商品情報が変わっています。確認が済むまで、この商品の価格・コメント操作は止めます。', parent).style.color = '#ff8a8a';
    el('p', '作業データ：' + j.code + '／' + j.title, parent);
    el('p', x.reason, parent);
    for (const c of x.candidates) {el('p', '最新CSV：' + c.code + '／' + c.title, parent);if (c.descriptionCodes?.some((v) => v !== c.code)) el('p', '説明文の管理番号：' + c.descriptionCodes.join('・') + '。Shopsの商品管理コードと説明文を確認してから最新CSVを読み込んでください。', parent).style.color = '#ff8a8a';link('現在のShops管理画面を確認', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(c.productId), el('p', '', parent));}
    if (!x.candidates.length) el('p', '最新CSVに該当する商品がありません。削除・売却とは決めつけません。', parent);
    if (!x.candidates.some((c) => c.productId === j.productId)) link('元のShops管理画面を確認', 'https://mercari-shops.com/seller/shops/qWn7JdhbsaotJpySx9NmFF/products/' + encodeURIComponent(j.productId), el('p', '', parent));
    productPageLink(j, parent, '登録済みの' + P[j.platform] + '商品ページを確認');
    if (owner || worker === 'OWNER') {
      const choice = select('確認結果', [['', '選んでください'], ['same', '同じ商品：現在のCSV情報へ訂正'], ['different', '別商品：旧商品の作業を終了（履歴を引き継がない）']], parent);
      const code = input('訂正先の管理番号（最新CSV）', 'text', parent);code.value = x.candidates.length === 1 ? x.candidates[0].code : '';
      const targetInfo = el('p', '', parent);let target = null;
      const find = () => {const rows = s.csv.catalog.filter((c) => c.code === code.value.trim());target = rows.length === 1 ? { productId: rows[0].shopItemId, code: rows[0].code, title: rows[0].title } : null;targetInfo.textContent = target ? '訂正先：' + target.code + '／' + target.title + '／' + target.productId : '最新CSVで一意に見つかりません。重複・番号を確認してください。';};
      const findButton = el('button', 'CSVの訂正先を確認', parent);findButton.onclick = find;
      const confirmed = input('商品写真・管理番号・URLを確認し、同一商品か別商品か判断しました', 'checkbox', parent);
      button(worker === 'OWNER' && !owner ? '確認を保存して反映' : 'スタッフへ渡す商品情報確認JSONを保存', async () => {
        if (!confirmed.checked || !choice.value) throw Error('写真・番号・URLと確認結果を確認してください');
        find();const d = N.identityDecision(s, j, choice.value, target, data.file.assignee, Date.now());
        if (worker === 'OWNER' && !owner) {await acceptIdentityDecision(d);return;}
        const a = document.createElement('a'),url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));a.href = url;a.download = '商品情報確認_' + data.file.assignee + '_' + j.code + '.json';a.click();setTimeout(() => URL.revokeObjectURL(url), 1000);
        msg = '確認JSONを保存しました。スタッフに渡して「JSON読込」から読み込んでもらってください。作業結果原本は変更していません。';
      }, parent);
    } else {
      el('p','この商品は要確認の一覧に1件だけまとめています。他販路で同じ確認や報告を繰り返さず、次の商品へ進んでください。詳細は結果JSONに残ります。',parent);
      const evidence=el('details','',parent);el('summary','追加で確認した内容を残す場合',evidence);const getEvidence=reportPageForm(evidence,j);
      button('確認内容を記録',async()=>{const v=getEvidence();await save({...data,events:N.append(data.file,data.events,{op:'identity_report',flowVersion:32,itemId:j.id,pageEvidence:v},Date.now()),submitted:false});msg='確認内容を保存しました。個別報告は不要です。';},evidence);
      el('p','オーナーから訂正JSONが届いた場合だけ「JSON読込」から読み込んでください。',parent);
    }
    button('この商品を待ちにして次の商品へ', () => {const next = N.due(s, Date.now()).find((k) => k.id !== j.id && !N.identityIssue(s, k) && !['sold', 'unlisted', 'reincarnating', 'identity_retired', 'hold', 'owner'].includes(k.task));taskFilter = 'all';selected = next?.id || null;editing = null;reviewing = null;}, parent);
  }
  function ownerIdentityList(s, parent) {
    const rows = N.identityIssues(s);if (!rows.length) return;
    el('h3', '商品情報の確認待ち ' + new Set(rows.map((x) => x.source.productId)).size + '商品', parent);
    const pick = select('確認する商品', rows.map((x) => {const j = s.items.find((k) => k.id === x.itemId);return [j.id, j.code + '／' + P[j.platform]];}), parent),panel = el('div', '', parent);
    const show = () => {panel.replaceChildren();renderIdentityReview(s, s.items.find((j) => j.id === pick.value), panel);};pick.onchange = show;show();
  }

  let identityBlockedSelection = false;
  async function render() {if(responsibility){try{await responsibility.prepare(currentState()?.items||[]);await responsibility.refresh();}catch{}}responsibilityBanner();await syncConfirmedIdentity();await syncIdentityDecisions();identityBlockedSelection = false;liveCopy=null;await renderView();protectResponsibilityDetail();window.dispatchEvent(new Event('ry132-owner-work-rendered'));guideSteps();guardPanel();window.RY132SaleContext?.render(identityBlockedSelection ? null : data, selected);const d = restoreDraft;restoreDraft = null;if (d && !$('detail').querySelector('[data-recovering]') && d.receipt === data?.file.receiptId && draftEvents(d) === JSON.stringify(data.events) && d.selected === selected) {for (const f of d.fields) {if((d.workDay||data.csvWorkDay)!==N.date(Date.now())&&f.label.startsWith('メルカリの'))continue;const n = Array.from($('detail').querySelectorAll('[aria-label]')).find((n) => n.getAttribute('aria-label') === f.label);if (n) {n.value = f.value;n.dispatchEvent(new Event('change', { bubbles: true }));}}}formBaseline = JSON.stringify(fields());}
  if (data?.draft && data.draft.receipt === data.file.receiptId && draftEvents(data.draft) === JSON.stringify(data.events)) {restoreDraft = data.draft;({ selected, editing, ending, reviewing, pendingCsv } = data.draft);}

  let syncingCsv = false;
  async function syncSharedCsv() {if (recovery || syncingCsv || !data || fault || pendingCsv) return;syncingCsv = true;try {const r = await SharedShopsCsv.read();if (!r || r.revision === data.sharedCsvRevision && csvReady() && currentState().csv?.flowVersion >= 37 || N.date(Date.parse(r.importedAt)) !== N.date(Date.now())) return;const d = snapshot();const e = N.csvEvent(data.file, r.text, r.name, r.modified, r.hash, currentState().items);const events = N.append(data.file, data.events, { ...e, flowVersion: 37 }, Date.now());d.events = events;await save({ ...data, events, sharedCsvRevision: r.revision, csvWorkDay: N.date(Date.parse(r.importedAt)), draft: null });restoreDraft = d;msg = '共通CSVを反映しました。入力途中の内容は保持しています。';await render();} catch (e) {msg = '共通CSV反映失敗：' + e.message;$('message').textContent = msg;} finally {syncingCsv = false;}}

  let soldState=null,soldByProduct;
  if (worker === 'OWNER' && !owner) {window.RY132OwnerWork = {
      candidateSale(c){
        const s=currentState();
        if(!s)return null;
        if(s!==soldState){soldState=s;soldByProduct=new Map(s.items.filter(j=>j.stage==='sold').map(j=>[j.productId,j]));}
        const j=soldByProduct.get(c.shopProductId);
        return j?.code===c.code?j:null;
      },
      async recordCandidateSale(c,via){
        if(!data||fault||data.file.assignee!=='OWNER'||window.ryNormalUpdateRequired)throw Error('オーナーの作業画面を更新してください。');
        const related=currentState().items.filter(j=>j.productId===c.shopProductId||j.code===c.code||j.url===c.url);
        if(related.some(j=>j.code!==c.code||j.productId!==c.shopProductId||j.platform==='mercari'&&j.url&&OwnerDaily.itemId(j.url)!==c.listingId))
          throw Error('商品ID・管理番号・商品URLを確認してください。');
        if(!related.length)return false;
        const j=related.find(k=>k.platform===via)||related.find(k=>k.platform==='mercari')||related[0];
        await recordOwnerSale(j,via);
        return true;
      },
      async linkPinpoint(r, cat) {
        if (!data || fault || data.file.assignee !== 'OWNER') throw Error('オーナーの作業JSONを読み込んでください');
        const rec = r.completed,c = r.c,context = this.context();
        const matches = context.records.flatMap((x) => x.items.filter((j) => j.platform === 'mercari' && (j.code === c.code || j.productId === c.shopProductId || j.url === c.url)).map((j) => ({ role: x.role, j })));
        
        const state = currentState(),own = state.items.find((j) => j.platform === 'mercari' && (j.code === c.code || j.productId === c.shopProductId || j.url === c.url));
        if (own?.pinpointKey === r.key) return own;
        await responsibility.assertOwner(c);
        if (matches.some((x) => x.role==='OWNER'&&!state.items.some((j) => j.id === x.j.id))) throw Error('別の受付に同じ商品があります。通常作業を確認してください');
        const row = cat.find((x) => x.code === c.code && x.shopItemId === c.shopProductId);if (!row) throw Error('本日のShops CSVで商品を確認してください');
        const catalog = { code: row.code, shopItemId: row.shopItemId, title: row.title, price: row.price, stock: row.stock, brand: row.brand || '', hashtags: row.hashtags || [] };
        const event = { op: 'pinpoint_start', flowVersion: 31, itemId: own?.id || 'pinpoint_' + c.listingId, confirmed: true, pinpoint: { key: r.key, code: c.code, productId: c.shopProductId, title: c.title, url: c.url, startedAt: rec.at, normalPrice: rec.basePrice, salePrice: rec.price, endAt: new Date(OwnerDaily.deadline(rec.endDate)).toISOString(), round: rec.round || 0, catalog } };
        await save({ ...data, events: N.append(data.file, data.events, event, Date.now()), submitted: false });return currentState().items.find((j) => j.id === event.itemId);
      },
      async cancelPinpoint(key) {const state = currentState(),j = state.items.find((j) => j.pinpointKey === key);if (!j) return;await save({ ...data, events: N.append(data.file, data.events, { op: 'pinpoint_cancel', flowVersion: 31, itemId: j.id, targetEventId: j.lastCompleted.id, confirmed: true }, Date.now()), submitted: false });},
      async refresh() {
        // The daily-candidate view also refreshes after startup. Preserve the
        // same product's draft across that second render.
        if(!restoreDraft&&data&&selected&&fields().length&&!pendingCsv&&!ending&&!reviewing)restoreDraft=snapshot();
        await render();
      },

      context() {const raw = DB.getItem('ry_owner_results_v1') || '{}';if (contextSnapshot && contextSnapshot.raw === raw && contextSnapshot.file === data?.file && contextSnapshot.events === data?.events) return {...contextSnapshot.value,...responsibility.context(contextSnapshot.value.records.flatMap(r=>r.items))};const records = [],all = JSON.parse(raw);if (data) all[data.file.receiptId] = { file: data.file, events: data.events };const seen = new Set();for (const r of Object.values(all)) {if (r.closedBy || seen.has(r.file.receiptId)) continue;seen.add(r.file.receiptId);const s = data && r.file === data.file && r.events === data.events ? currentState() : N.replay(r.file, r.events);records.push({ role: r.file.assignee, items: s.items });}const s = currentState();const value = { records, catalog: s?.csv?.catalog || [], csvDay: s?.csv ? N.date(Date.parse(s.csv.at)) : null };contextSnapshot = {raw, file: data?.file, events: data?.events, value};return {...value,...responsibility.context(records.flatMap(r=>r.items))};},
      async open(id) {if (JSON.stringify(fields()) !== formBaseline && !confirm('入力途中の内容があります。対象商品へ移りますか？')) return;const target=currentState()?.items.find(j=>j.id===id);if(!target)throw Error('この商品のオーナー作業JSONを開いてください。');taskFilter=filterFor(target);selected = id;editing = null;reviewing = null;ending = false;await render();return true;}
    };window.dispatchEvent(new Event('ry132-owner-api-ready'));}


  async function refreshResponsibility(){if(window.RY132Saving||!responsibility)return;try{await responsibility.prepare(currentState()?.items||[]);await responsibility.refresh(true);}catch{}responsibilityBanner();protectResponsibilityDetail();}
  window.addEventListener('focus',refreshResponsibility);
  const responsibilityTimer=setInterval(refreshResponsibility,60000);
  window.addEventListener('pagehide',()=>clearInterval(responsibilityTimer),{once:true});
  document.addEventListener('click',e=>{if(!staffPage()||!e.target.closest?.('#detail a'))return;const j=currentState().items.find(j=>j.id===selected);if(!responsibility?.ready()||j&&responsibility.owned(j)){e.preventDefault();e.stopImmediatePropagation();protectResponsibilityDetail();}},true);
  let gateDay = N.date(Date.now());async function checkDay() {if (recovery || window.RY132Saving) return;const day = N.date(Date.now());if (day !== gateDay) {gateDay = day;if (data && !fault) await temporarySave();pendingCsv = null;pendingSharedCsv = null;await render();}}setInterval(checkDay, 1000);window.addEventListener('focus', async () => {await checkDay();await syncSharedCsv();});window.addEventListener('storage', async (e) => {if (e.key === SharedShopsCsv.KEY) await syncSharedCsv();});window.addEventListener('shared-csv-updated', () => setTimeout(syncSharedCsv, 0));window.addEventListener('ry-durable-external', async (e) => {if (e.detail.key === SharedShopsCsv.KEY) await syncSharedCsv();});
  window.addEventListener('beforeunload', (e) => {if (window.RY132Saving || !checkpoint() && (dirty() || JSON.stringify(fields()) !== formBaseline)) {e.preventDefault();e.returnValue = '';}});window.addEventListener('ry-durable-external', async (e) => {e = e.detail;if (e.key === KEY) {if (worker === 'OWNER' && !owner && !recovery && JSON.stringify(fields()) === formBaseline) {try {const raw = DB.getItem(KEY),next = JSON.parse(raw);N.replay(next.file, next.events);data = next;storedRaw = raw;fault = false;selected = null;editing = null;reviewing = null;ending = false;taskFilter = 'all';msg = 'オーナー用入口の更新を反映しました。';await render();return;} catch {}}fault = true;msg = '別画面で記録が変わりました。入力途中の内容を確認して再読込してください。';await render();}});await render();await syncSharedCsv();
})();
