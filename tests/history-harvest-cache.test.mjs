import test from 'node:test';
import assert from 'node:assert/strict';
import {runHistoryHarvester} from '../history-harvest-cache.js';
test('identical event repeats are cheap, edits, swipes and external blocks invalidate',()=>{
 const ctx={chat:[{mes:'A'},{mes:'B',extra:{}}]},settings={},root={},store={seenTags:[],seenRpNarrative:[]};let calls=0;
 const run=()=>runHistoryHarvester(ctx,settings,root,store,0,()=>++calls);
 assert.equal(run(),1);assert.equal(run(),0);
 ctx.chat[0].mes='edited';assert.equal(run(),2);
 ctx.chat[1].extra.extblocks='block';assert.equal(run(),3);
 ctx.chat[1].swipe_id=1;assert.equal(run(),4);
 settings.phoneActivityVersion=2;assert.equal(run(),5);
 store.seenTags=[];assert.equal(run(),6);
 assert.equal(run(),0);
});
