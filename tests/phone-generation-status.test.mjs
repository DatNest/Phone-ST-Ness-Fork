import test from 'node:test';
import assert from 'node:assert/strict';
import {beginGeneration,generationPhase,endGeneration,generationSnapshot,clearGenerationError} from '../phone-generation-status.js';
test('concurrent requests and failures stay in their own RP chat',()=>{
 const a={},b={},id=beginGeneration(a,'ig'),id2=beginGeneration(a,'tw');
 generationPhase(a,id,'wait');assert.equal(generationSnapshot(a).active.length,2);
 assert.equal(generationSnapshot(b).active.length,0);
 endGeneration(a,id,new Error('timeout'));assert.equal(generationSnapshot(a).error.message,'timeout');
 endGeneration(a,id2);assert.equal(generationSnapshot(a).active.length,0);
 clearGenerationError(a);assert.equal(generationSnapshot(a).error,null);
});
