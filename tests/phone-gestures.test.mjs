import test from 'node:test';
import assert from 'node:assert/strict';
import {swipeAccepted,swipeAxis} from '../phone-gestures.js';
test('quick short flick and long slow drag commit; accidental taps and diagonals do not',()=>{
 assert.equal(swipeAccepted(22,4,50,360),true);
 assert.equal(swipeAccepted(-65,8,600,360),true);
 assert.equal(swipeAccepted(12,1,25,360),true);
 assert.equal(swipeAccepted(7,1,25,360),false);
 assert.equal(swipeAccepted(55,60,100,360),false);
 assert.equal(swipeAxis(4,3),'');assert.equal(swipeAxis(7,-1),'x');assert.equal(swipeAxis(12,2),'x');assert.equal(swipeAxis(2,-12),'y');
});
