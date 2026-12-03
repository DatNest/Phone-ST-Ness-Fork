import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSmsMarkers,parseMarkedSms,buildMarkedSmsSnapshot,markedSmsSnapshot,recentSmsPosts,mergeMarkedSmsEntries,parseSmsDate} from '../rp-sms-markers.js';
test('screenshot Markdown format captures sender time and photo',()=>{
 const raw='Narration\n> ***18:10 | ААНГ:*** [Фото: глиняная кружка с имбирным отваром]\n> ***18:10 | ААНГ:*** Докладываю: выжил.\n';
 const rows=parseMarkedSms(raw,defaultSmsMarkers);
 assert.equal(rows.length,2);assert.equal(rows[0].name,'ААНГ');assert.equal(rows[0].time,'18:10');assert.equal(rows[0].photoDesc,'глиняная кружка с имбирным отваром');assert.equal(rows[0].text,'');assert.equal(rows[1].text,'Докладываю: выжил.');
});
test('custom HTML block and explicit recipient',()=>{
 const rows=parseMarkedSms('<sms><b>07:35 | Кларк → Несс:</b> Привет!<br>08:01 | Джимми → Несс: Доброе утро.</sms>',{start:'<sms>',end:'</sms>',template:'{time} | {name} → {to}: {text}'});
 assert.equal(rows.length,2);assert.equal(rows[1].to,'Несс');assert.equal(rows[0].text,'Привет!');
});
test('mirrored sources do not duplicate, repeated messages remain, image persists',()=>{
 const raw='> 18:10 | Аанг: [Фото: кружка]\n> 18:10 | Аанг: [Фото: кружка]';
 const message={mes:raw,extra:{display_text:raw}};
 const first=buildMarkedSmsSnapshot(message,defaultSmsMarkers);
 assert.equal(first.rows.length,2);first.rows[0].img='/images/test.png';message.extra.glassphoneMarkedSms=first;
 assert.equal(buildMarkedSmsSnapshot(message,defaultSmsMarkers),first);
 assert.equal(markedSmsSnapshot(message).rows[0].img,'/images/test.png');
 message.mes='> 18:11 | Аанг: Привет';message.extra.display_text=message.mes;assert.equal(markedSmsSnapshot(message),null);
});
test('only two latest real RP posts selected',()=>{const p=recentSmsPosts([{mes:'a'},{mes:'b'},{mes:'system',is_system:true},{mes:'c'}]);assert.equal(p.count,3);assert.equal(p.picked[0].index,1);assert.equal(p.picked[1].index,3);});

test('optional dates are parsed without inventing a year',()=>{
 const rows=parseMarkedSms('> 03.09 18:10 | Аанг: Привет',{template:'{date} {time} | {name}: {text}'});
 assert.equal(rows[0].date.label,'03.09');assert.equal(rows[0].date.year,undefined);assert.equal(parseSmsDate('31.02'),null);assert.equal(parseSmsDate('2026-09-03').year,2026);
});
test('marked photos merge with explicit tags and retain time, images, and hide state',()=>{
 const mark={idx:2,dir:'in',text:'',photoDesc:'кружка',rpMarked:true,rpTime:'18:10',eventId:'2:100',img:'/new.png'};
 const explicit={idx:2,dir:'in',text:'[Фото: кружка]',photoDesc:'кружка',img:'/old.png',tagText:'tag'};
 const normalize=x=>String(x||'').toLowerCase().trim();
 const result=mergeMarkedSmsEntries([explicit,mark],normalize);
 assert.equal(result.length,1);assert.equal(result[0].rpTime,'18:10');assert.equal(result[0].img,'/new.png');assert.equal(result[0].text,'');
 assert.equal(mergeMarkedSmsEntries([explicit,{...mark,rpMarkerHidden:true}],normalize).length,0);
 assert.equal(mergeMarkedSmsEntries([mark,{...mark,eventId:'2:101'}],normalize).length,2);
});

test('figure spaces, CRLF, escaped quotes, optional Markdown and wrapped sender are accepted',()=>{
 const raw='Narration\r\n> \u2007***18:10\u2007|\u2007ААНГ:*** [Фото: глиняная кружка]\r\n&gt; ***18:10 |\r\nААНГ:*** Докладываю: выжил.\r\nNarration';
 for(const start of ['>','> ***','>\u2007***']){
  const rows=parseMarkedSms(raw,{...defaultSmsMarkers,start});
  assert.equal(rows.length,2);assert.equal(rows[0].name,'ААНГ');assert.equal(rows[0].photoDesc,'глиняная кружка');assert.equal(rows[1].text,'Докладываю: выжил.');
 }
});
test('rendered HTML quote mirror can contain multiple messages',()=>{
 const raw='<blockquote><p><strong>18:10 | ААНГ:</strong> [Фото: кружка]</p><p><b>18:10 | ААНГ:</b> Выжил.</p></blockquote><p>18:11 | Кто-то: Не SMS.</p>';
 const rows=parseMarkedSms(raw,defaultSmsMarkers);assert.equal(rows.length,2);assert.equal(rows[1].text,'Выжил.');
});
test('zero-result old snapshot is reparsed; old imported rows are retained after format change',()=>{
 const m={mes:'> 18:10 | Аанг: Привет'};
 const first=buildMarkedSmsSnapshot(m,defaultSmsMarkers);m.extra={glassphoneMarkedSms:{...first,revision:1,rows:[]}};
 assert.equal(buildMarkedSmsSnapshot(m,defaultSmsMarkers).rows.length,1);
 m.extra.glassphoneMarkedSms=first;
 const different=buildMarkedSmsSnapshot(m,{...defaultSmsMarkers,start:'<sms>',end:'</sms>'});
 assert.equal(different.diagnostic.matched,0);assert.equal(different.rows.length,1);
});
test('manual scan range extends only explicit request',()=>{const chat=Array.from({length:40},(_,i)=>({mes:'post '+i}));assert.equal(recentSmsPosts(chat).picked.length,2);assert.equal(recentSmsPosts(chat,()=>false,30).picked.length,30);});
