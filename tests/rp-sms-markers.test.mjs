import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSmsMarkers,parseMarkedSms,buildMarkedSmsSnapshot,markedSmsSnapshot,recentSmsPosts} from '../rp-sms-markers.js';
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
