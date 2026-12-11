import test from 'node:test';
import assert from 'node:assert/strict';
import {phoneWardrobeMode,setPhoneWardrobeMode,phoneWardrobeOptions} from '../phone-wardrobe-mode.js';
test('Phone wardrobe source keeps prior per-photo choices and inherits the live preference for new photos',()=>{
 assert.equal(phoneWardrobeMode({},{}),'description');
 assert.equal(phoneWardrobeMode({},{imageWardrobeMode:'merge'}),'merge');
 assert.equal(phoneWardrobeMode({useLatestOutfit:true},{imageWardrobeMode:'merge'}),'rp');
 assert.equal(phoneWardrobeMode({useLatestOutfit:false},{imageWardrobeMode:'rp'}),'description');
 const post={};setPhoneWardrobeMode(post,'merge');
 assert.deepEqual(post,{wardrobeMode:'merge',useLatestOutfit:true});
 assert.equal(phoneWardrobeMode(post,{}),'merge');
 assert.equal(phoneWardrobeMode(post,{},'description'),'description');
 assert.match(phoneWardrobeOptions('rp'),/value="rp" selected/);
});
