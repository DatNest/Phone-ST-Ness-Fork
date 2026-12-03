import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSmsAttachmentDrafts,normalizeSmsPhotoDescription,smsPhotoToken,SMS_PHOTO_DESCRIPTION_LIMIT} from '../sms-attachment.js';

test('SMS attachment drafts do not cross RP chats or recipients',()=>{
    const drafts=createSmsAttachmentDrafts(),a={},b={};
    assert.equal(drafts.get(a,'alice'),null);
    drafts.set(a,'alice',{description:'  Cup of coffee  '});
    drafts.set(a,'group:friends',{image:'data:image/jpeg;base64,abc'});
    drafts.set(b,'alice',{description:'Another RP'});
    assert.deepEqual(drafts.get(a,'alice'),{image:'',description:'Cup of coffee'});
    assert.deepEqual(drafts.get(a,'group:friends'),{image:'data:image/jpeg;base64,abc',description:''});
    drafts.set(a,'alice',{image:'new.jpg',description:'old'});
    assert.deepEqual(drafts.get(a,'alice'),{image:'new.jpg',description:''});
    drafts.set(a,'alice',{description:'new description'});
    assert.deepEqual(drafts.get(a,'alice'),{image:'',description:'new description'});
    drafts.clear(a,'alice');
    assert.equal(drafts.get(a,'alice'),null);
    assert.equal(drafts.get(b,'alice').description,'Another RP');
    assert.equal(drafts.get(a,'group:friends').image,'data:image/jpeg;base64,abc');
    assert.equal(drafts.set(a,'empty',{description:'  '}),null);
});

test('Described MMS tokens preserve captions and remain safe in existing phone tags',()=>{
    const desc=normalizeSmsPhotoDescription('  Coffee\n *sunrise* <!-- --> ');
    assert.equal(desc,'Coffee ∗sunrise∗ ‹!-- --›');
    assert.equal(normalizeSmsPhotoDescription('x'.repeat(250)).length,SMS_PHOTO_DESCRIPTION_LIMIT);
    for(const en of [false,true]){
        const token=smsPhotoToken(desc,en);
        assert.equal((token+' caption').replace(/\*(?:фото|photo):[^*]*\*\s*/i,''),'caption');
        assert.equal(smsPhotoToken('',en),en?'*photo*':'*фото*');
        const marker='<!--tel:out:'+JSON.stringify({to:'Alice',photo:desc})+'-->';
        const match=marker.match(/<!--\s*tel:out:(\{[\s\S]*?\})\s*-->/i);
        assert.equal(JSON.parse(match[1]).photo,desc);
    }
});

test('One SMS composer supports both file and description paths; existing generator handles sent MMS',()=>{
    const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const ui=source('ui.js'),state=source('state.js'),social=source('social.js');
    assert.match(ui,/pick\.onclick=\(\)=>file\.click\(\)/);
    assert.match(ui,/commitAttachment\(\{description\}\)/);
    assert.match(ui,/if \(draftDesc\) markerBase\.photo = draftDesc/);
    assert.match(ui,/image:draftImg, photoDescription:draftDesc/);
    assert.match(ui,/imgDesc: m\.photoDesc, author, ak: mine \? 'user'/);
    assert.match(ui,/rewriteSmsTag\(m, t, \(j\) => \{ j\.img = src; \}\)/);
    assert.doesNotMatch(ui,/_smsDraftImage/);
    assert.match(state,/if \(body \|\| entry\.img \|\| entry\.photoDesc\) pushMsg/);
    assert.match(state,/else if \(to && \(body \|\| entry\.img \|\| entry\.photoDesc\)\)/);
    assert.match(social,/photoDescription \? .*React to it as the actual received photo/);
});
