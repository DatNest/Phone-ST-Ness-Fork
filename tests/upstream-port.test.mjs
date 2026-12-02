import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {parseBirthdayDate,nextBirthdayDate,resolveBirthdayYear,birthdaysOnDate,birthdayMemoryLine} from '../birthday-dates.js';
import {calendarWidgetHtml} from '../calendar-widget.js';
import {resolvePhoneImageAspect} from '../image-aspect.js';
import {requireCompleteImagePrompt} from '../image-prompt-completion.js';
import {SMS_REACTIONS,smsReactions,toggleSmsReaction,preserveSmsMedia,appleReaction} from '../sms-reactions.js';

const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');

test('Birthdays repeat on story dates, validate leap day, and never assume the device year',()=>{
 assert.deepEqual(parseBirthdayDate('29.02'),{day:29,month:2,year:null});
 assert.equal(parseBirthdayDate('29.02.1997'),null);
 const birthday={id:'birthday:a',name:'Aang',day:29,month:2,year:1996};
 assert.equal(nextBirthdayDate(birthday,'2025-01-01'),'2025-02-28');
 assert.equal(nextBirthdayDate(birthday,''),'');
 assert.equal(birthdaysOnDate({birthdays:[birthday]},'2025-02-28').length,1);
 assert.equal(resolveBirthdayYear({day:3,month:12},'2026-01-01',23).year,2002);
 assert.equal(resolveBirthdayYear({day:3,month:12},'',23),null);
 assert.match(birthdayMemoryLine({birthdays:[birthday]},'2025-02-28'),/TODAY/);
 assert.equal(birthdayMemoryLine({birthdays:[birthday]},''),'');
 const calendar=source('plans.js');
 assert.match(calendar,/return ''; \/\/ Unknown story date/);
 assert.match(calendar,/if \(!isPhoneAppInstalled\('calendar'\) \|\| !rpToday\(\)\) return ''/);
 assert.match(source('ui.js'),/if \(!today\) \{/);
});

test('Calendar widget escapes plan text and marks the correct date',()=>{
 const html=calendarWidgetHtml('2026-12-02',[{date:'2026-12-02',text:'"><script>'}]);
 assert.match(html,/data-cal-date="2026-12-02" aria-current="date"/);
 assert.match(html,/&quot;&gt;&lt;script&gt;/);
 assert.doesNotMatch(html,/<script>/);
 assert.match(source('home-layout.js'),/if\(!today\)/);
});

test('Old single SMS reactions, new arrays, and media fields survive changes',()=>{
 assert.deepEqual(smsReactions({react:'heart'}),['heart']);
 assert.deepEqual(smsReactions({reactions:['heart','fire','heart','bad']}),['heart','fire']);
 assert.deepEqual(toggleSmsReaction({react:'heart'},'fire'),['heart','fire']);
 assert.deepEqual(toggleSmsReaction({reactions:['heart','fire']},'heart'),['fire']);
 assert.deepEqual(preserveSmsMedia({text:'hello'},{img:'a.png',photoDesc:'photo',stickerId:'s'}),{text:'hello',img:'a.png',photo:'photo',stickerId:'s'});
 for(const reaction of SMS_REACTIONS){
  const html=appleReaction(reaction.id);
  const url=html.match(/src="([^"]+)"/)?.[1];
  assert.ok(url?.startsWith('file:'),reaction.id);
  assert.ok(existsSync(new URL(url)),reaction.id);
 }
 assert.match(source('ui.js'),/if\(message\.rpInferred\)\{[\s\S]*?meta\.rpSmsReactions\[message\.eventId\]/);
 assert.match(source('ui.js'),/j\.reactions=\[\.\.\.values\];preserveSmsMedia/);
 assert.match(source('state.js'),/Array\.isArray\(getMeta\(\)\.rpSmsReactions\[eventId\]\)/);
});

test('Image aspect constraints and incomplete external-block responses',()=>{
 assert.equal(resolvePhoneImageAspect('3:4',{apiType:'novelai'}),'2:3');
 assert.equal(resolvePhoneImageAspect('4:3',{apiType:'novelai'}),'3:2');
 assert.equal(resolvePhoneImageAspect('4:3',{apiType:'gemini'}),'4:3');
 assert.equal(resolvePhoneImageAspect('4:3',{apiType:'novelai',aspectRatio:'1:1'}),'1:1');
 assert.throws(()=>requireCompleteImagePrompt({choices:[{finish_reason:'length'}]}),{name:'ImagePromptIncomplete'});
 assert.doesNotThrow(()=>requireCompleteImagePrompt({choices:[{finish_reason:'stop'}]}));
 assert.match(source('external-image-blocks.js'),/requireCompleteImagePrompt\(data\);/);
});

test('Notes drawings and palette integration preserve private notes and per-chat settings',()=>{
 const code=source('notes.js').replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 let meta={},saved=0,logs=[];
 const api=new Function('getMeta','saveMeta','isPhoneAppInstalled','logSocialToChat','removeJournalEntry','getUserName',code+'\nreturn {addNote,updateNote,getNotes,getSharedNotes,notesInjectBlock,toggleNoteShared};')(
  ()=>meta,()=>saved++,()=>true,(...args)=>logs.push(args),()=>{},()=>'Ji');
 const sketch={strokes:[{tool:'brush',points:[[0.5,0.5,0.5]]}]};
 const n=api.addNote('',sketch);
 assert.ok(n);assert.equal(n.shared,false);assert.equal(api.notesInjectBlock(),'');assert.equal(logs.length,0);
 sketch.strokes.push({tool:'eraser',points:[]});
 assert.equal(n.drawing.strokes.length,1);
 api.updateNote(n.id,'Private plan',sketch);
 assert.equal(n.drawing.strokes.length,2);
 api.toggleNoteShared(n.id);assert.match(api.notesInjectBlock(),/Private plan/);
 meta={};assert.equal(api.getNotes().length,0);
 assert.ok(saved>=3);
 assert.match(source('ui.js'),/const saveCss=\(\)=>\{appearanceSettings\(\)\.customCss=cssArea\?\.value\|\|'';saveAppearance\(\);applySkin\(\);\}/);
 assert.match(source('notes-ui.js'),/if\(getNotes\(\)!==draft\.owner\)return/);
});

test('Ness-specific integration points remain in the merged files',()=>{
 const ui=source('ui.js'),state=source('state.js'),soc=source('social.js'),home=source('home-layout.js');
 assert.match(ui,/createStoryClockSync/);
 assert.match(ui,/cancelStoryClockSync/);
 assert.match(ui,/appearanceSettings/);
 assert.match(home,/appearanceSettings, saveAppearance/);
 assert.match(state,/extractRoleplaySms/);
 assert.match(state,/parseHtStoryClock/);
 assert.match(soc,/resolveClockTokenLimit/);
 assert.match(soc,/storyClock \? resolveClockTokenLimit/);
 for(const file of ['appearance-profiles.js','npc-initiative.js','roleplay-social.js','narrator-context.js','story-clock-guard.js','story-clock-sync.js','clock-token-limit.js','social-prompt-overrides.js'])assert.ok(existsSync(new URL('../'+file,import.meta.url)));
});
