const test = require('node:test');
const assert = require('node:assert/strict');
const sales = require('./normal_sales');

const now = Date.parse('2026-12-01T00:00:00Z');
const stamp = new Date(now).toISOString();
function fixture(shopsPrice) {
  const items = ['D100', 'D101', 'D102', 'D103'].map((code, i) => ({
    id: code, productId: 'product' + i, title: code, code, platform: 'yahoo_flea',
    url: i ? 'https://paypayfleamarket.yahoo.co.jp/item/z' + i : '',
    listedAt: '2026-10-01T00:00:00Z', dueAt: '2026-10-12T00:00:00Z',
    round: 0, previousKind: null, historyRef: 'catalog'
  }));
  const file = { format:'ry-normal-v1', type:'instruction', receiptId:'20261201_1000',
    code:items[0].code, assignee:'A', issuedAt:stamp,
    source:{sha256:'a'.repeat(64), createdTime:stamp, modifiedTime:stamp, fileName:'product_data_test.csv'},
    comments:{start:'start', eve:'eve'}, items };
  let events = [];
  const add = event => { events = sales.append(file, events, event, now); };
  const state = () => sales.replay(file, events);
  add({op:'csv', fileName:file.source.fileName, fileModifiedAt:stamp, sha256:file.source.sha256,
    latestConfirmed:true, catalog:items.map(i=>({shopItemId:i.productId, code:i.code, title:i.title, price:shopsPrice, stock:1}))});
  add({op:'inspect', itemId:'D100', flowVersion:17, saleState:'missing', identityConfirmed:true, conflict:false, duplicateChecked:true});
  for (const [index, item] of items.entries()) {
    if (!index) continue;
    add({op:'capture', itemId:item.id, capture:{format:'ry132-capture-v1', code:item.code, platform:item.platform,
      url:item.url, state:'selling', price:6000, likes:index===3?1:0, listedAt:'2026-09-0'+(4-index)+'T00:00:00Z', capturedAt:stamp}});
  }
  return {state, add, file, get events(){return events;}};
}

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
