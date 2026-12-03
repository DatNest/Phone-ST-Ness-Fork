import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsPalette,contrast} from '../settings-palette.js';
test('every settings text surface meets 4.5:1 on light, dark and midtone backgrounds',()=>{
 for(const bg of [[238,232,215],[44,31,23],[119,119,119],[20,110,210],[230,120,190]]){
  const p=settingsPalette(bg);for(const surface of [p.bg,p.surface,p.field]){assert.ok(contrast(surface,p.ink)>=4.5);assert.ok(contrast(surface,p.muted)>=4.5);}
  assert.ok(contrast(p.ink,p.onInk)>=4.5);
 }
 assert.equal(settingsPalette([238,232,215]).light,true);assert.equal(settingsPalette([44,31,23]).light,false);
});