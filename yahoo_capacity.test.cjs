const test = require('node:test');
const assert = require('node:assert/strict');
const sales = require('./normal_sales');

const {fixture,now}=require('./yahoo_capacity_fixture.cjs');

test('上限スキップを未出品として保存し、訂正できる', () => {
  const f=fixture(10499);
  assert.equal(f.state().items[0].target,9999);
  f.add({op:'capacity_skip',itemId:'D100',confirmed:true});
  const s=f.state();
  assert.equal(s.items[0].stage,'unlisted');
  assert.match(s.items[0].reason,/出品上限/);
  assert.equal(s.items[0].lastCompleted,undefined);
  assert.deepEqual(sales.result(f.file,f.events,now).events,f.events);
  f.add({op:'correct_status',itemId:'D100',targetEventId:s.statusRecords.at(-1).eventId,confirmed:true});
  assert.equal(f.state().items[0].stage,'list');
});

test('1万円ちょうどは古い順に提示し、停止1件の記録後も新規出品を続ける', () => {
  const f=fixture(10500), incoming=f.state().items[0];
  assert.equal(incoming.target,10000);
  assert.throws(()=>f.add({op:'capacity_skip',itemId:incoming.id,confirmed:true}));
  const candidates=sales.yahooCapacityCandidates(f.state(),incoming);
  assert.deepEqual(candidates.map(x=>x.item.id),['D102','D101']);
  const pause=(id,url)=>f.add({op:'capacity_pause',itemId:id,incomingId:incoming.id,url,confirmed:true});
  assert.throws(()=>pause('D103',f.state().items[3].url));
  pause('D102',candidates[0].capture.url);
  assert.throws(()=>pause('D101',candidates[1].capture.url));
  assert.equal(f.state().items[2].stage,'unlisted');
  assert.equal(f.state().items[0].stage,'list');
  f.add({op:'execute',flowVersion:17,itemId:incoming.id,price:10000,confirmed:true,url:'https://paypayfleamarket.yahoo.co.jp/item/z999'});
  assert.equal(f.state().items[0].lastCompleted.kind,'list');
});

test('Shops 14,999円はスキップ、15,000円はYahoo予定額14,500円でも枠を空ける',()=>{
 for(const [amount,allow] of [[14999,false],[15000,true],[16000,true]]){
  const f=fixture(amount),j=f.state().items[0];
  assert.equal(sales.yahooCapacityPrice(f.state(),j,now),amount);
  const skip=()=>f.add({op:'capacity_skip',flowVersion:29,itemId:j.id,confirmed:true});
  if(allow)assert.throws(skip,/15,000/);else{skip();assert.match(f.state().items[0].reason,/Shopsセール前価格 14,999円/);}
 }
});

test('登録済みタイムセール中12,000円でもセール前15,000円で判定する',()=>{
 const f=fixture(12000,{productId:'2JPWT9dD7ZsA2zawcoS66U'}),j=f.state().items[0];
 assert.equal(f.state().csv.catalog[0].price,12000);
 assert.equal(sales.yahooCapacityPrice(f.state(),j,now),15000);
 assert.throws(()=>f.add({op:'capacity_skip',flowVersion:29,itemId:j.id,confirmed:true}));
 f.add({op:'capacity_delete',flowVersion:29,itemId:'D102',incomingId:j.id,url:f.state().items[2].url,confirmed:true});
 assert.equal(f.state().items[2].capacityRemoval,'deleted');
});

test('A/B/OWNERで削除または公開停止を1件だけ記録し、取消と出品完了まで保存する',()=>{
 for(const assignee of ['A','B','OWNER'])for(const op of ['capacity_delete','capacity_pause']){
  const f=fixture(15000,{assignee}),j=f.state().items[0],source=f.state().items[2].url;
  const candidates=sales.yahooCapacityCandidates(f.state(),j);
  assert.deepEqual(candidates.map(x=>x.item.id),['D102','D101']);
  assert.throws(()=>f.add({op,flowVersion:29,itemId:'D103',incomingId:j.id,url:f.state().items[3].url,confirmed:true}));
  f.add({op,flowVersion:29,itemId:'D102',incomingId:j.id,url:source,confirmed:true});
  let after=f.state().items[2];
  assert.equal(after.stage,'unlisted');assert.equal(after.capacitySourceUrl,source);
  assert.equal(after.url,op==='capacity_delete'?'':source);
  assert.match(after.reason,op==='capacity_delete'?/削除済み/:/公開停止済み/);
  assert.throws(()=>f.add({op,flowVersion:29,itemId:'D101',incomingId:j.id,url:f.state().items[1].url,confirmed:true}));
  const json=JSON.parse(JSON.stringify(sales.result(f.file,f.events,now)));
  assert.deepEqual(sales.replay(f.file,json.events),f.state());
  f.add({op:'correct_status',itemId:'D102',targetEventId:f.state().statusRecords.at(-1).eventId,confirmed:true});
  assert.equal(f.state().items[2].url,source);assert.equal(f.state().items[2].stage,'wait');
  f.add({op,flowVersion:29,itemId:'D102',incomingId:j.id,url:source,confirmed:true});
  f.add({op:'execute',flowVersion:25,itemId:j.id,price:j.target,confirmed:true,url:'https://paypayfleamarket.yahoo.co.jp/item/z999'});
  assert.equal(f.state().items[0].lastCompleted.kind,'list');
 }
});

test('Shops価格不明・古いCSV・管理番号不一致は候補削除へ進めない',()=>{
 const f=fixture(15000),j=f.state().items[0];
 for(const mode of ['price','day','code']){
  const state=structuredClone(f.state());
  if(mode==='price')state.csv.catalog[0].price=null;
  if(mode==='day')state.csv.at='2026-11-30T00:00:00Z';
  if(mode==='code')state.csv.catalog[0].code='D900';
  assert.throws(()=>sales.yahooCapacityPrice(state,j,now));
 }
});
