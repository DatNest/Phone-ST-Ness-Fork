import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveClockTokenLimit,resolvePhoneTokenLimit,normalizePhoneTokenLimit,imageTextConnection} from '../clock-token-limit.js';
test('inherits named connection preset or live ST generation limit',()=>{
 const ctx={mainApi:'openai',chatCompletionSettings:{openai_max_tokens:4096},extensionSettings:{connectionManager:{profiles:[{id:'a',api:'custom',preset:'fast'},{id:'b',api:'text',preset:'local'},{id:'c',api:'custom'}]}},CONNECT_API_MAP:{custom:{selected:'openai'},text:{selected:'textgenerationwebui'}},getPresetManager:type=>({getCompletionPresetByName:()=>type==='openai'?{openai_max_tokens:8192}:{genamt:1024}})};
 assert.equal(resolveClockTokenLimit(ctx,'a',300),8192);
 assert.equal(resolveClockTokenLimit(ctx,'b',300),1024);
 assert.equal(resolveClockTokenLimit(ctx,'c',300),4096);
 assert.equal(resolveClockTokenLimit(ctx,'',300),4096);
 ctx.mainApi='textgenerationwebui';assert.equal(resolveClockTokenLimit(ctx,'',768),768);
 assert.throws(()=>resolveClockTokenLimit(ctx,'missing',300));
});

test('phone max_tokens uses an exact override, or inherits the selected preset dynamically',()=>{
 const ctx={mainApi:'openai',chatCompletionSettings:{openai_max_tokens:4096},extensionSettings:{connectionManager:{profiles:[{id:'a',api:'custom',preset:'fast'},{id:'b',api:'text',preset:'local'}]}},CONNECT_API_MAP:{custom:{selected:'openai'},text:{selected:'textgenerationwebui'}},getPresetManager:type=>({getCompletionPresetByName:()=>type==='openai'?{openai_max_tokens:8192}:{genamt:2048}})};
 assert.equal(resolvePhoneTokenLimit(ctx,'a',300,16384),16384);
 assert.equal(resolvePhoneTokenLimit(ctx,'a',300,128),128);
 assert.equal(resolvePhoneTokenLimit(ctx,'a',300,65536),65536);
 assert.equal(resolvePhoneTokenLimit(ctx,'a',300,0),8192);
 assert.equal(resolvePhoneTokenLimit(ctx,'b',300,'0'),2048);
 assert.equal(resolvePhoneTokenLimit(ctx,'',300,0),4096);
 ctx.chatCompletionSettings.openai_max_tokens=12288;
 assert.equal(resolvePhoneTokenLimit(ctx,'',300,0),12288);
 ctx.mainApi='textgenerationwebui';
 assert.equal(resolvePhoneTokenLimit(ctx,'',768,0),768);
 for(const invalid of ['',-1,NaN,Infinity,'bad',Number.MAX_SAFE_INTEGER+1])assert.equal(normalizePhoneTokenLimit(invalid),0);
 assert.equal(normalizePhoneTokenLimit('8193'),8193);
 assert.throws(()=>resolvePhoneTokenLimit(ctx,'missing',300,0));
});

test('image text profile and token budget are independent from phone social generation',()=>{
 assert.deepEqual(imageTextConnection({socialProfileId:'chat',socialMaxTokens:4000}),{profileId:'chat',configured:4000});
 assert.deepEqual(imageTextConnection({socialProfileId:'chat',socialMaxTokens:4000,imageTextProfileId:'vision',imageTextMaxTokens:0}),{profileId:'vision',configured:0});
 assert.deepEqual(imageTextConnection({socialProfileId:'chat',socialMaxTokens:4000,imageTextProfileId:'vision',imageTextMaxTokens:8192}),{profileId:'vision',configured:8192});
 assert.deepEqual(imageTextConnection({socialProfileId:'chat',socialMaxTokens:4000,imageTextMaxTokens:1234}),{profileId:'chat',configured:1234});
});
