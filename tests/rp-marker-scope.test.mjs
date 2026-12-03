import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveMarkerProfile,usesSharedMarkers,changeMarkerScope,writeMarkerProfile} from '../rp-marker-scope.js';
test('old global settings migrate without overwriting existing values',()=>{
 const g={storyClockTimeStart:'custom=',rpSmsMarkers:{enabled:true,start:'<sms>',end:'</sms>',every:1,template:'{time} {name}: {text}'}};
 const a={},b={};
 assert.equal(usesSharedMarkers(a),true);assert.equal(effectiveMarkerProfile(g,a).storyClockTimeStart,'custom=');
 assert.equal(effectiveMarkerProfile(g,b).rpSmsMarkers.start,'<sms>');
});
test('shared edits propagate to linked chats and never change private settings',()=>{
 const g={storyClockTimeStart:'old=',rpSmsMarkers:{start:'>'}},a={},b={},c={};
 changeMarkerScope(g,b,false);
 writeMarkerProfile(g,b,{storyClockTimeStart:'B=',rpSmsMarkers:{start:'B',end:'end'}});
 writeMarkerProfile(g,a,{storyClockTimeStart:'A=',rpSmsMarkers:{start:'A',end:'end'}});
 assert.equal(effectiveMarkerProfile(g,c).storyClockTimeStart,'A=');
 assert.equal(effectiveMarkerProfile(g,b).storyClockTimeStart,'B=');
 changeMarkerScope(g,b,true);
 assert.equal(effectiveMarkerProfile(g,b).rpSmsMarkers.start,'A');
 writeMarkerProfile(g,b,{rpSmsMarkers:{start:'C',end:'end'}});
 assert.equal(effectiveMarkerProfile(g,a).rpSmsMarkers.start,'C');
 changeMarkerScope(g,b,false);
 assert.equal(effectiveMarkerProfile(g,b).rpSmsMarkers.start,'B');
 assert.equal(effectiveMarkerProfile(g,a).rpSmsMarkers.start,'C');
});
test('first opt-out copies current values; snapshots are independent after reload',()=>{
 const g={rpSmsMarkers:{enabled:true,start:'>','end':'\\n'}},a={};
 changeMarkerScope(g,a,false);
 const copy=JSON.parse(JSON.stringify(a));
 writeMarkerProfile(g,{}, {rpSmsMarkers:{start:'<m>',end:'</m>'}});
 assert.equal(effectiveMarkerProfile(g,copy).rpSmsMarkers.start,'>');
 assert.equal(effectiveMarkerProfile(g,copy).rpSmsMarkers.enabled,true);
 assert.equal(effectiveMarkerProfile(g,{}).rpSmsMarkers.start,'<m>');
});
