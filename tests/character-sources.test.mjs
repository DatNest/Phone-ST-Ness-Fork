import test from 'node:test';
import assert from 'node:assert/strict';
import {collectCharacterSources,characterSourcesPrompt,selectedCharacterCards,writeCharacterSources,characterSourceRows,characterSourceKey} from '../character-sources-core.js';
const identity=x=>String(x).toLowerCase();
test('explicit card and disabled entry load without activation, live content, no other actor',async()=>{
 const root={profileSources:{'character:aang':[{type:'card',card:'a.png'},{type:'entry',book:'AU',entry:'7'},{type:'entry',book:'AU',entry:'7'}],'character:sora':[{type:'entry',book:'other',entry:'9'}]}};
 const cards=[{avatar:'a.png',name:'Aang AU',description:'new card'},{avatar:'b.png',name:'Aang',description:'wrong card'}];let content='current entry',calls=0;
 const run=()=>collectCharacterSources({root,actors:['Aang','AANG'],cards,identity,loadBook:async name=>{assert.equal(name,'AU');calls++;return {entries:{7:{uid:7,disable:true,content}}};}});
 let rows=await run();assert.equal(rows.length,1);assert.equal(rows[0].sources.length,2);assert.equal(calls,1);assert.ok(characterSourcesPrompt(rows).includes('current entry'));assert.ok(!characterSourcesPrompt(rows).includes('wrong card'));assert.equal(selectedCharacterCards(root,'aang',cards)[0],cards[0]);
 content='updated entry';rows=await run();assert.ok(characterSourcesPrompt(rows).includes('updated entry'));assert.equal(calls,2);
});
test('unlinked and missing entries do not select another source',async()=>{
 const root={profileSources:{'character:aang':[{type:'entry',book:'AU',entry:'missing'}]}};let errors=0;
 const rows=await collectCharacterSources({root,actors:['Aang','Sora'],identity,loadBook:async()=>({entries:{}}),report:()=>errors++});
 assert.equal(rows.length,0);assert.equal(errors,1);
});

test('contact creation and both contact editors use the same canonical key; source lists are independent',()=>{
 const root={profileSources:{'social:aang':[{type:'custom',text:'social bio'}]}};
 assert.equal(writeCharacterSources(root,'aang',[{type:'card',card:'a.png'},{type:'entry',book:'AU',entry:'7'},{type:'custom',text:'ignored'}]),true);
 assert.equal(characterSourceRows(root,'aang').length,2);
 assert.equal(characterSourceRows(root,'sora').length,0);
 assert.equal(root.profileSources[characterSourceKey('aang')][1].entry,'7');
 assert.equal(root.profileSources['social:aang'][0].text,'social bio');
 assert.equal(writeCharacterSources(root,'sora',[{type:'entry',book:'AU',entry:'8'}]),true);
 assert.equal(characterSourceRows(root,'aang')[1].entry,'7');
});
