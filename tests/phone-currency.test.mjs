import test from 'node:test';
import assert from 'node:assert/strict';
import {customCurrencyDefinition,currencyConversionFactor,currencyInfo,roundCurrency,setCustomCurrencySource} from '../currencies.js';
import {phoneMonetaryFields} from '../phone-currency-fields.js';
test('story currency metadata, conversion and chat isolation',()=>{
 const x=customCurrencyDefinition({code:'X-gold',name:'Gold',symbol:'✦',one:'coin',few:'coins',many:'coins',minor:2,rate:100,reference:'RUB'});
 assert.equal(currencyConversionFactor(currencyInfo('RUB'),x),.01);
 assert.equal(currencyConversionFactor(x,currencyInfo('RUB')),100);
 assert.equal(currencyConversionFactor(x,currencyInfo('USD')),null);
 assert.equal(roundCurrency(1.234,x.code,[x]),1.23);
 let defs=[x];setCustomCurrencySource(()=>defs);assert.equal(currencyInfo(x.code).symbol,'✦');defs=[];assert.equal(currencyInfo(x.code).symbol,x.code);
 assert.throws(()=>customCurrencyDefinition({code:'USD',name:'bad'}));
});
test('app conversion enumerates money only and deduplicates shared records',()=>{
 const ad={payment:500,paid:200};const root={social:{ofEarned:9,ofSubs:12,ofPosts:[{price:2,tips:3,likes:7,comments:[{tip:3}]}],advertising:{offers:[ad],active:ad}},twitch:{myStream:{donTotal:8,viewers:10,chat:[{don:8}]}},casino:{won:7,spins:2}};
 const fields=phoneMonetaryFields(root);assert.equal(fields.filter(([o,k])=>o===ad&&k==='payment').length,1);assert.ok(fields.some(([o,k])=>k==='ofEarned'));assert.ok(!fields.some(([o,k])=>['ofSubs','likes','viewers','spins'].includes(k)));
});
