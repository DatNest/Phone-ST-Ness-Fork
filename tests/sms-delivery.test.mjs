import test from 'node:test';
import assert from 'node:assert/strict';
import {revealSmsBatch,smsTypingDelay,deliveryPending} from '../sms-delivery.js';
test('each reply gets its own typing delay and ordered reveal; close stops visual playback',async()=>{
 const replies=[{from:'Aang',text:'Hi'},{from:'Sora',text:'Hello again'},{from:'Aang',text:'Bye'}],events=[];let active=true;
 await revealSmsBatch(replies,{isCurrent:()=>active,showTyping:r=>events.push('typing '+r.from),reveal:(r,i)=>{events.push('show '+r.from);if(i===1)active=false;},wait:async ms=>assert.ok(ms>=200)});
 assert.deepEqual(events,['typing Aang','show Aang','typing Sora','show Sora']);
 assert.ok(smsTypingDelay({text:'a'.repeat(500)},1)<=1650);
 assert.equal(deliveryPending({deliveryId:'sms1',deliveryOrder:1},{id:'sms1',revealed:1}),true);
 assert.equal(deliveryPending({deliveryId:'sms1',deliveryOrder:0},{id:'sms1',revealed:1}),false);
});
