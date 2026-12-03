import { getMeta, getThread, resolveContactKey, renameContact, addManualContact, saveMeta, isSmsBlocked, randomNumber, saveGroupNotes, groupMemberColors, saveGroupMemberColors, displayName } from './state.js';
import { getContactAvatar, setContactAvatar, handleFor, setContactHandle, compressImage } from './social.js';
import { saveBase64AsFile } from '../../../utils.js';
import { openPhoneSheet, closePhoneSheet } from './phone-modal.js';
import { editThreadAppearance } from './thread-appearance.js';
import { lang } from './i18n.js';
import { applyProfileTheme,profileSourcesHtml,bindProfileSources } from './profile-sources-ui.js';
import {characterSourceKey} from './character-sources-core.js';
import {memberColor,defaultMemberColor} from './group-member-colors.js';
import { contactAvatarGeneratorHtml, bindContactAvatarGenerator } from './contact-avatar-ui.js';
const L=(ru,en)=>lang()==='en'?en:ru;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const I=n=>'<i class="fa-solid '+n+'" aria-hidden="true"></i>';
function avatar(t){const url=getContactAvatar(t.key);return url?'<img src="'+esc(url)+'" alt="">':t.isGroup?I('fa-users'):'<span>'+esc(t.name.slice(0,1).toUpperCase())+'</span>';}
export function openThreadProfile(screen,thread,api){
    const t=getThread(thread.key)||thread,root=getMeta(),src=getContactAvatar(t.key),handle=t.isGroup?'':handleFor('contact:'+t.key,t.originalName||t.name);
    const colors=t.isGroup?groupMemberColors(t.key):{};
    const colorRows=(t.members||[]).map(name=>{const key=resolveContactKey(name),label=displayName(key,name),src=getContactAvatar(key);return '<div class="gp-member-color-row" data-member-key="'+esc(key)+'"><span class="gp-member-color-avatar">'+(src?'<img src="'+esc(src)+'" alt="" loading="lazy">':esc(label.slice(0,1).toUpperCase()))+'</span><span class="gp-member-color-name">'+esc(label)+'</span><input type="color" value="'+memberColor(colors,key)+'" aria-label="'+esc(L('Цвет: ','Color: ')+label)+'"><button type="button" data-color-reset title="'+L('Вернуть автоматический цвет','Reset to automatic color')+'" aria-label="'+L('Вернуть автоматический цвет','Reset to automatic color')+'">'+I('fa-rotate-left')+'</button></div>';}).join('');
    const shade=openPhoneSheet(screen,t.name,'<div class="gp-contact-profile">'+
        '<div class="gp-contact-profile-hero"><div class="gp-contact-profile-backdrop"></div><div class="gp-contact-avatar-wrap"><button type="button" class="gp-profile-avatar" id="gp-profile-avatar" aria-label="'+L('Изменить фото контакта','Change contact photo')+'">'+avatar(t)+'</button>'+
        '<input type="file" accept="image/*" id="gp-profile-avatar-file" hidden>'+(!t.isGroup?contactAvatarGeneratorHtml():'')+'</div><h1>'+esc(t.name)+'</h1><p>'+esc(t.isGroup?(t.members||[]).join(', '):t.originalName+' · '+handle)+'</p>'+
        '<div class="gp-profile-shortcuts">'+(!t.isGroup?'<button type="button" data-profile-call title="'+L('Звонок','Call')+'" aria-label="'+L('Звонок','Call')+'" '+(!t.numberKnown && !t.number?'disabled':'')+'>'+I('fa-phone')+'</button>':'')+
        '<button type="button" data-profile-wall title="'+L('Оформление чата','Chat appearance')+'" aria-label="'+L('Оформление чата','Chat appearance')+'">'+I('fa-image')+'</button></div></div>'+
        '<div class="gp-profile-fields"><label>'+L('Имя в твоих контактах','Your saved name')+'<input id="gp-profile-name" maxlength="60" value="'+esc(t.name)+'"></label>'+
        (!t.isGroup?'<label>'+L('Ник','Handle')+'<input id="gp-profile-handle" maxlength="21" value="'+esc(handle)+'"></label><label>'+L('Номер телефона','Phone number')+'<div class="gp-profile-number-row"><input id="gp-profile-number" maxlength="60" value="'+esc(t.number)+'"><button type="button" id="gp-profile-number-generate" title="'+L('Сгенерировать номер','Generate number')+'" aria-label="'+L('Сгенерировать номер','Generate number')+'">'+I('fa-rotate-right')+'</button></div></label>':'')+
        (t.isGroup?'<label>'+L('Заметка чата для ИИ','Group notes for AI')+'<textarea id="gp-group-notes" rows="5" maxlength="6000" placeholder="'+L('Тема, отношения участников, общие шутки, о чём говорить…','Topic, relationships, shared jokes, conversation focus…')+'">'+esc(t.notes||'')+'</textarea><small>'+L('Только в запросах этой группы. Участники не получают заметку как сообщение.','Only in this group’s model requests. Not sent as a chat message.')+'</small></label>':'')+
        (t.isGroup?'<details class="gp-profile-sources gp-group-colors"><summary><i class="fa-solid fa-palette"></i><span>'+L('Цвета участников','Member colors')+'</span><small>'+String(t.members?.length||0)+'</small></summary><div class="gp-ps-body"><p>'+L('Оттенок всей плашки сообщения участника в этой группе.','Tint of the member’s entire message bubble in this group.')+'</p>'+colorRows+'</div></details>':profileSourcesHtml({character:true}))+
        '<button class="gp-web-primary" id="gp-profile-save">'+L('Сохранить изменения','Save changes')+'</button></div>'+
        '<div class="gp-profile-actions">'+(!t.isGroup?'<button data-profile-legacy="gp-sms-block">'+I(isSmsBlocked(t.key)?'fa-lock-open':'fa-ban')+' '+L(isSmsBlocked(t.key)?'Разблокировать SMS':'Заблокировать SMS',isSmsBlocked(t.key)?'Unblock SMS':'Block SMS')+'</button>':'<button data-profile-legacy="gp-add-member">'+I('fa-user-plus')+' '+L('Добавить участника','Add a member')+'</button><button data-profile-legacy="gp-kick-member">'+I('fa-user-minus')+' '+L('Убрать участника','Remove a member')+'</button>')+
        (screen.querySelector('#gp-tin-open')?'<button data-profile-legacy="gp-tin-open">'+I('fa-fire')+' '+L('Анкета в Тиндере','Dating profile')+'</button>':'')+
        '<button class="gp-profile-danger" data-profile-legacy="gp-del">'+I('fa-trash-can')+' '+L(t.isGroup?'Удалить чат':'Удалить контакт',t.isGroup?'Delete chat':'Delete contact')+'</button></div></div>','thread:'+t.key);
    shade.classList.add('gp-contact-profile-shade');
    applyProfileTheme(shade.querySelector('.gp-web-sheet'));
    if(!t.isGroup)bindProfileSources(shade,{key:characterSourceKey(resolveContactKey(t.key)),name:t.originalName||t.name,character:true});
    shade.querySelectorAll('.gp-member-color-row').forEach(row=>{
        const key=row.dataset.memberKey,input=row.querySelector('input[type=color]');
        input.oninput=()=>{Object.defineProperty(colors,key,{value:input.value,writable:true,configurable:true,enumerable:true});};
        row.querySelector('[data-color-reset]').onclick=()=>{delete colors[key];input.value=defaultMemberColor(key);};
    });
    if(src)shade.querySelector('.gp-contact-profile-backdrop').style.backgroundImage='url('+JSON.stringify(src)+')';
    const avatarButton=shade.querySelector('#gp-profile-avatar'),file=shade.querySelector('#gp-profile-avatar-file');
    if(!t.isGroup)shade.cleanup=bindContactAvatarGenerator(shade,{contact:()=>({key:t.key,name:t.originalName||t.name}),toast:api.toast,
        onBusy:busy=>{avatarButton.disabled=busy;shade.querySelector('#gp-profile-save').disabled=busy;},
        onGenerated:result=>{setContactAvatar(t.key,result.image,result);avatarButton.innerHTML='<img src="'+esc(result.image)+'" alt="">';shade.querySelector('.gp-contact-profile-backdrop').style.backgroundImage='url('+JSON.stringify(result.image)+')';api.changed();}});
    avatarButton.onclick=()=>file.click();
    file.onchange=async()=>{
        const chosen=file.files[0];if(!chosen)return;const saveButton=shade.querySelector('#gp-profile-save');avatarButton.disabled=true;saveButton.disabled=true;
        try{const data=await compressImage(chosen,512,.85);const url=await saveBase64AsFile(data.slice(data.indexOf(',')+1),'glassphone',(t.isGroup?'group_':'contact_')+Date.now(),'jpeg');
            if(typeof url!=='string'||!url.trim())throw Error('Image upload returned no file path');
            if(getMeta()!==root)return;setContactAvatar(t.key,url);
            if(!shade.isConnected){api.render();return;}
            avatarButton.innerHTML='<img src="'+esc(url)+'" alt="">';shade.querySelector('.gp-contact-profile-backdrop').style.backgroundImage='url('+JSON.stringify(url)+')';
            const header=screen.querySelector('#gp-contact-profile');if(header)header.innerHTML=avatar(t);
            api.toast(L('Фото сохранено','Photo saved'),'fa-check');
        }catch(e){if(shade.isConnected)api.toast(L('Не удалось загрузить фото','Could not upload photo'),'fa-circle-exclamation');}finally{if(shade.isConnected){avatarButton.disabled=false;saveButton.disabled=false;file.value='';}}
    };
    shade.querySelector('#gp-profile-number-generate')?.addEventListener('click',()=>{shade.querySelector('#gp-profile-number').value=randomNumber();});
    shade.querySelector('#gp-profile-save').onclick=()=>{
        if(getMeta()!==root)return;
        const name=shade.querySelector('#gp-profile-name').value.trim();renameContact(t.key,name);
        if(t.isGroup){saveGroupNotes(t.key,shade.querySelector('#gp-group-notes').value);saveGroupMemberColors(t.key,colors);}
        if(!t.isGroup){
            const nick=shade.querySelector('#gp-profile-handle').value.trim();if(nick!==handle)setContactHandle(t.key,nick);
            const number=shade.querySelector('#gp-profile-number').value.trim();
            let contact=getMeta().contacts.find(c=>resolveContactKey(c.name)===t.key);if(!contact){addManualContact(t.originalName,number);contact=getMeta().contacts.find(c=>resolveContactKey(c.name)===t.key);}if(contact)contact.number=number;
            saveMeta();
        }
        api.changed();closePhoneSheet(shade);api.render();api.toast(L('Изменения сохранены','Changes saved'),'fa-check');
    };
    shade.querySelector('[data-profile-wall]').onclick=()=>{closePhoneSheet(shade);editThreadAppearance(screen,t.key,api);};
    shade.querySelector('[data-profile-call]')?.addEventListener('click',()=>{closePhoneSheet(shade);api.call(t);});
    shade.querySelectorAll('[data-profile-legacy]').forEach(b=>b.onclick=()=>{const target=screen.querySelector('#'+b.dataset.profileLegacy);closePhoneSheet(shade);target?.click();});
}
export function decorateThreadHeader(screen,t,api){
    const old=screen.querySelector('.gp-thread-header');if(!old)return;
    const back=old.querySelector('#gp-back'),hidden=document.createElement('div');hidden.className='gp-thread-legacy-tools';hidden.hidden=true;
    while(old.firstChild)hidden.appendChild(old.firstChild);
    const header=document.createElement('header');header.className='gp-thread-header gp-thread-float';
    header.innerHTML='<button class="gp-thread-name-pill" id="gp-thread-info"><b>'+esc(t.name)+'</b></button><button class="gp-thread-avatar-pill" id="gp-contact-profile" aria-label="'+L('Профиль и настройки контакта','Contact profile and settings')+'">'+avatar(t)+'</button>';
    if(back)header.prepend(back);old.replaceWith(header);header.after(hidden);
    const open=()=>openThreadProfile(screen,t,api);
    header.querySelector('#gp-contact-profile').onclick=open;header.querySelector('#gp-thread-info').onclick=open;
}
