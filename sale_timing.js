(function(root){'use strict';
const DAY=86400000,JST=9*3600000;
function endInfo(endAt){const end=Date.parse(endAt);if(!Number.isFinite(end))throw Error('終了日時を確認してください');const d=new Date(end+JST),midnight=d.getUTCHours()===0&&d.getUTCMinutes()===0&&d.getUTCSeconds()===0&&d.getUTCMilliseconds()===0;const label=new Date(end+JST-(midnight?1:0));const day=label.toISOString().slice(0,10);return {end,day,label:day.replaceAll('-','/')+' '+(midnight?'24時':String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0'))};}
function notice(endAt,now=Date.now()){const info=endInfo(endAt);if(now<info.end)return {text:'',warning:false};const today=new Date(now+JST).toISOString().slice(0,10),days=Math.round((Date.parse(today)-Date.parse(info.day))/DAY);return {text:days>=2?'期限が過ぎています。終了処理をお願いします。':days===1?'昨日でセール期間が終了しました。終了処理をお願いします。':'セール期間が終了しました。終了処理をお願いします。',warning:days>=2};}
const api={endInfo,notice};if(typeof module!=='undefined')module.exports=api;else root.SaleTiming=api;
})(globalThis);
