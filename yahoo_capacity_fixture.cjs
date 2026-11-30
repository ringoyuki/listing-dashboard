const sales=require('./normal_sales');
const now = Date.parse('2026-12-01T00:00:00Z');
const stamp = new Date(now).toISOString();
function fixture(shopsPrice,options={}) {
  const items = ['D100', 'D101', 'D102', 'D103'].map((code, i) => ({
    id: code, productId: i===0&&options.productId?options.productId:'product'+i, title: code, code, platform: 'yahoo_flea',
    url: i ? 'https://paypayfleamarket.yahoo.co.jp/item/z' + i : '',
    listedAt: '2026-10-01T00:00:00Z', dueAt: '2026-10-12T00:00:00Z',
    round: 0, previousKind: null, historyRef: 'catalog'
  }));
  const file = { format:'ry-normal-v1', type:'instruction', receiptId:'20261201_1000',
    code:items[0].code, assignee:options.assignee||'A', issuedAt:stamp,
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


module.exports={fixture,now,stamp};
