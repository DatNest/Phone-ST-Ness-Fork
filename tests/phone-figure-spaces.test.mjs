import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIGURE_SPACE_RULE,phoneTextPrompt,normalizePhoneModelResult,parsePhoneJson} from '../phone-text.js';

test('Formatting instruction is shared and independent of prefill',()=>{
 const prompt='Return JSON: {"text":"hello world"}';
 assert.equal(phoneTextPrompt(prompt,false),prompt);
 assert.equal(phoneTextPrompt(prompt,true).split('<additional_formatting>').length,2);
 assert.ok(phoneTextPrompt(prompt,true).includes(FIGURE_SPACE_RULE));
 assert.match(FIGURE_SPACE_RULE,/Also use FIGURE SPACE \(U\+2007\) after punctuation/);
 assert.ok(phoneTextPrompt(prompt,true).startsWith(prompt));
});

test('Plain and structured model outputs restore ordinary prose spaces',()=>{
 assert.equal(normalizePhoneModelResult('Привет,\u2007как\u2007дела?',true),'Привет, как дела?');
 assert.equal(normalizePhoneModelResult('1997-10-23\u2007|\u200717:30',true),'1997-10-23 | 17:30');
 const raw='{\u2007"text":"Hello,\u2007world",\u2007"from":"Clark\u2007Kent","id":"opaque\u2007id","url":"https://example.test/a\u2007b"}';
 assert.deepEqual(JSON.parse(normalizePhoneModelResult(raw,true)),{text:'Hello, world',from:'Clark Kent',id:'opaque\u2007id',url:'https://example.test/a\u2007b'});
 assert.deepEqual(parsePhoneJson('[{"text":"line\\u2007two","key":"a\\u2007b"}]'),[{text:'line two',key:'a\u2007b'}]);
 assert.equal(JSON.parse(normalizePhoneModelResult('[{"text":"hi\u2007there"}]',true))[0].text,'hi there');
 assert.equal(normalizePhoneModelResult('Привет\u2007мир',false),'Привет\u2007мир');
 assert.equal(normalizePhoneModelResult(raw,false),raw);
 assert.equal(normalizePhoneModelResult('[tag]\u2007hello',true),'[tag] hello');
});

test('Every phone-owned text route uses the shared setting',()=>{
 const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const social=source('social.js'),external=source('external-image-blocks.js');
 assert.match(social,/const useFigureSpaces = !!st.jailbreakFigureSpaces;/);
 assert.equal((social.match(/phoneTextPrompt\(prompt,useFigureSpaces\)/g)||[]).length,2);
 assert.match(social,/useFigureSpaces\\s*\\?\\s*normalizePhoneModelResult\\(text,true\\)/);
 assert.match(social,/phoneTextPrompt\(testPrompt,st.jailbreakFigureSpaces\)/);
 assert.match(external,/const figureSpaces = !!phoneSettings.jailbreakFigureSpaces/);
 assert.match(external,/phoneTextPrompt\\(content, figureSpaces\\)/);
 assert.match(external,/block.name,figureSpaces\)/);
 assert.match(source('index.js'),/gp-set-jb-figspaces/);\n assert.doesNotMatch(source('index.js'),/gp-set-figspaces/);
});
