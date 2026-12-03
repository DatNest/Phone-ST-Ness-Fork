import test from 'node:test';
import assert from 'node:assert/strict';
import {buildActivityContext,archivePublicPosts} from '../phone-activity-core.js';
import {groupMessagesFor,membershipChange} from '../group-sms-core.js';
const identity=x=>String(x||'').toLowerCase().replace(/^contact:|^cast:/,'');
const root={social:{ofNamedSubscribers:[{name:'Aang',active:true},{name:'Sora',active:false}],ofPosts:[{id:'p',caption:'subscriber content',price:0,comments:[{author:'Aang',ak:'cast:aang',text:'own OF comment'}]},{id:'paid',caption:'locked content',price:10}],tweets:[{id:'t',author:'Aang',ak:'cast:aang',text:'my old tweet',time:4,replies:[{author:'Ji',ak:'user',text:'answer to Aang'}]}],igPosts:[{id:'i',author:'Ji',ak:'user',caption:'public image',comments:[{author:'Sora',text:'public comment'}]}],instagram:{threads:[{contactKey:'aang',messages:[{dir:'in',text:'Aang direct secret'}]},{contactKey:'sora',messages:[{dir:'in',text:'Sora direct secret'}]}]}},channels:{anon:{id:'anon',name:'Anon',posts:[{id:'a',from:'SECRET_REAL_AUTHOR',text:'public rumor'}]}}};
const group={key:'group:class',isGroup:true,originalName:'Class',members:['Aang','Sora'],groupEvents:[{idx:5,joined:['Aang']}],messages:[{idx:1,dir:'in',from:'Sora',text:'BEFORE_JOIN'},{idx:6,dir:'in',from:'Aang',text:'AFTER_JOIN'}]};
test('recipient sees own posts, replies, subscription, eligible private posts, own Direct and group; no others private data',()=>{
 const result=buildActivityContext({root,threads:[group],actors:['Aang'],identity,user:'Ji',budget:18000});
 for(const value of ['Own active subscription','subscriber content','own OF comment','my old tweet','answer to Aang','Aang direct secret','AFTER_JOIN','public comment'])assert.ok(result.includes(value),value);
 for(const value of ['locked content','Sora direct secret','BEFORE_JOIN','SECRET_REAL_AUTHOR','Own former subscription'])assert.ok(!result.includes(value),value);
});
test('public feed contains no private subscription or conversations',()=>{
 const result=buildActivityContext({root,threads:[group],actors:['Aang'],identity,includePrivate:false,user:'Ji'});
 assert.ok(result.includes('my old tweet'));for(const value of ['subscriber content','Aang direct secret','AFTER_JOIN','SECRET_REAL_AUTHOR','Own active subscription'])assert.ok(!result.includes(value),value);
});
test('former and unrelated subscribers cannot see paid content or other subscriptions',()=>{
 const result=buildActivityContext({root,threads:[group],actors:['Sora'],identity,user:'Ji'});
 assert.ok(result.includes('Own former subscription'));assert.ok(!result.includes('subscriber content'));assert.ok(!result.includes('Aang direct secret'));
});
test('feed refresh archive preserves previous publication and comments',()=>{
 const social={tweets:[...root.social.tweets]};archivePublicPosts(social,'tw',social.tweets);social.tweets=[];
 const result=buildActivityContext({root:{social},actors:['Aang'],identity,user:'Ji'});
 assert.ok(result.includes('my old tweet'));assert.ok(result.includes('answer to Aang'));assert.ok(result.includes('archived'));
});
test('membership uses canonical identity and latest join',()=>{
 assert.deepEqual(membershipChange(['Aang'],['aang','Sora'],identity),{joined:['Sora'],left:[]});
 assert.equal(groupMessagesFor(group,'AANG',identity).length,1);assert.equal(groupMessagesFor(group,'Zuko',identity).length,0);
});

test('reinvited member remembers their earlier membership, not messages during absence',()=>{
 const t={members:['Aang'],groupEvents:[{idx:2,left:['Aang']},{idx:5,joined:['Aang']}],messages:[{idx:1},{idx:3},{idx:6}]};assert.deepEqual(groupMessagesFor(t,'Aang',identity).map(m=>m.idx),[1,6]);
});

test('archived public activity is compact, never stores image bytes and excludes private posts',()=>{
 const s={};const posts=Array.from({length:100},(_,i)=>({id:String(i),author:'Aang',ak:'cast:aang',time:i,caption:'Caption',image:'data:image/png;base64,'+'X'.repeat(5000),comments:Array.from({length:30},(_,j)=>({author:'Aang',text:'C'.repeat(600),time:j}))}));
 posts.push({id:'secret',private:true,text:'SECRET_ARCHIVE'});archivePublicPosts(s,'ig',posts);
 const data=JSON.stringify(s.phoneActivityArchive);assert.ok(data.length<91000);assert.ok(!data.includes('base64'));assert.ok(!data.includes('SECRET_ARCHIVE'));assert.ok(s.phoneActivityArchive.length<=40);
});
