import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHONE_SOCIAL_PROMPT_DEFAULTS, socialPromptExtras, normalizedSocialPrompts } from '../social-prompt-overrides.js';

test('Private SMS has its own live-texting default, including for old installations',()=>{
    const defaults=PHONE_SOCIAL_PROMPT_DEFAULTS;
    assert.ok(defaults.privateSms);
    assert.match(defaults.privateSms,/not a roleplay scene/);
    assert.match(defaults.privateSms,/not a quota/);
    const settings={socialPromptOverrides:{groupSms:'Custom group',global:'Custom global'}};
    assert.equal(socialPromptExtras(settings,'privateSms'),'Custom global\n'+defaults.privateSms);
    assert.equal(socialPromptExtras(settings,'groupSms'),'Custom global\nCustom group');
});

test('Private SMS editing, empty overrides and prompt-pack import remain independent',()=>{
    const settings={socialPromptOverrides:{privateSms:'Private style',groupSms:'Group style',global:'Global style'}};
    assert.equal(socialPromptExtras(settings,'privateSms'),'Global style\nPrivate style');
    assert.equal(socialPromptExtras(settings,'groupSms'),'Global style\nGroup style');
    assert.deepEqual(normalizedSocialPrompts(JSON.parse(JSON.stringify(settings.socialPromptOverrides))),settings.socialPromptOverrides);
    assert.equal(socialPromptExtras({socialPromptOverrides:{global:'',privateSms:''}},'privateSms'),'');
    assert.throws(()=>normalizedSocialPrompts({privateSms:123}),/Invalid prompt field/);
    assert.throws(()=>normalizedSocialPrompts({privateSms:'a'.repeat(12001)}),/Invalid prompt field/);
});

test('Existing editor and actual SMS request select the matching prompt',()=>{
    const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.match(source('index.js'),/data-social-prompt="privateSms"/);
    assert.match(source('index.js'),/data-social-prompt="groupSms"/);
    assert.match(source('social.js'),/socialPromptExtras\(getSettings\(\),isGroup\?'groupSms':'privateSms'\)/);
    assert.match(source('social.js'),/Every reply has "from":/);
});
