import test from 'node:test';
import {contrast} from '../settings-palette.js';
import assert from 'node:assert/strict';
import {memberColor,defaultMemberColor,normalizeMemberColors,GROUP_REPLY_LIMIT,groupBubbleBase,memberBubblePalette} from '../group-member-colors.js';
import {PHONE_SOCIAL_PROMPT_DEFAULTS,normalizedSocialPrompts,socialPromptExtras} from '../social-prompt-overrides.js';
test('valid per-member color, fallback, independent group palette',()=>{const a=normalizeMemberColors({aang:'#ABCDEF',sora:'invalid'});assert.equal(memberColor(a,'aang'),'#abcdef');assert.equal(memberColor(a,'sora'),defaultMemberColor('sora'));assert.equal(memberColor({},'aang'),defaultMemberColor('aang'));assert.equal(Object.keys(a).length,1);assert.equal(GROUP_REPLY_LIMIT,10);});
test('editable group prompt survives export normalization without replacing other fields',()=>{const settings={socialPromptOverrides:normalizedSocialPrompts({groupSms:'Custom chat style',twitterFeed:'Twitter style'})};assert.ok(socialPromptExtras(settings,'groupSms').includes('Custom chat style'));assert.ok(!socialPromptExtras(settings,'groupSms').includes('Twitter style'));assert.ok(PHONE_SOCIAL_PROMPT_DEFAULTS.groupSms.includes('OPEN beat'));assert.equal(normalizedSocialPrompts({groupSms:''}).groupSms,'');});

test('member tint colors the whole bubble with readable foreground on light and dark themes',()=>{
 const light=groupBubbleBase('rgb(238,232,215)','',.9),dark=groupBubbleBase('rgb(38,35,42)','',.9);
 for(const base of [light,dark,groupBubbleBase('rgb(230,220,210)','#352820',.7),[119,119,119]]){
  const red=memberBubblePalette(base,'#bd596e'),blue=memberBubblePalette(base,'#397b9d');
  assert.ok(red.background!==blue.background);
  for(const p of [red,blue,memberBubblePalette(base,'#000000'),memberBubblePalette(base,'#ffffff')])assert.ok(contrast(p.rgb,p.inkRgb)>=4.5);
 }
 assert.equal(memberBubblePalette(light,'#397b9d').ink,'rgb(0,0,0)');
 assert.equal(memberBubblePalette(dark,'#397b9d').ink,'rgb(255,255,255)');
});
