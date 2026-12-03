import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProfileSources,profileEntries,profileSourcesPrompt,profileInk} from '../profile-source-core.js';
test('selected sources are bounded and identifiable',()=>{assert.equal(normalizeProfileSources([{type:'bad'},{type:'entry',book:'world',entry:0}]).length,1);assert.equal(normalizeProfileSources([{type:'entry',entry:0}])[0].entry,'0');assert.equal(profileEntries({entries:{0:{uid:0,comment:'Clark',content:'Reporter'}}})[0].id,'0');});
test('source prompt distinguishes public and private information',()=>{const p=profileSourcesPrompt('Clark','social',[{title:'card',content:'Reporter'}],'Russian');assert.ok(p.includes('never expose private facts'));assert.ok(p.includes('Reporter'));});
test('light and dark profile surfaces get contrasting ink',()=>{assert.equal(profileInk([238,232,215]),'#111111');assert.equal(profileInk([35,28,21]),'#ffffff');});
