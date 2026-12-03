import test from 'node:test';
import assert from 'node:assert/strict';
import {setSubscriberState,subscriberCount,subscriberFact} from '../of-subscriber-core.js';
test('named subscription is idempotent and preserves previous count',()=>{const r=[];assert.equal(setSubscriberState(r,'Кларк Кент',true),true);assert.equal(setSubscriberState(r,' кларк  кент ',true),false);assert.equal(subscriberCount(20,r),21);assert.equal(setSubscriberState(r,'Кларк Кент',false),true);assert.equal(subscriberCount(20,r),20);assert.ok(subscriberFact(r).includes('Former subscribers'));assert.equal(setSubscriberState(r,'Кларк Кент',true),true);assert.equal(subscriberCount(20,r),21);assert.ok(subscriberFact(r).includes('before the first RP post'));});
