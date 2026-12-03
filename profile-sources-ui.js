import { getMeta, saveMeta, stripThink } from './state.js';
import { generateProfileFromSources } from './social.js';
import { lang } from './i18n.js';
import { normalizeProfileSources,profileEntries,profileCardId,profileCardText,profileInk } from './profile-source-core.js';
const L=(ru,en)=>lang()==='en'?en:ru;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const types=[['card','Карточка персонажа','Character card'],['persona','Персона игрока','Player persona'],['entry','Лорбук · запись','Lorebook entry'],['world','Лорбук мира · целиком','World lorebook'],['custom','Своя информация','Custom information']];
const label=t=>{const x=types.find(x=>x[0]===t);return x?L(x[1],x[2]):t;};
export function profileSourcesHtml({character=false}={}){return '<details class="gp-profile-sources"><summary><i class="fa-solid fa-book-open" aria-hidden="true"></i><span>'+(character?L('Источники персонажа для ИИ','Character sources for AI'):L('Источники профиля','Profile sources'))+'</span><small data-ps-count></small></summary><div class="gp-ps-body"><p>'+(character?L('Карточка и записи лорбука читаются при ответах за этого персонажа, независимо от ключей активации. Если ничего не выбрано, работает обычный контекст. Сохраняется для контакта.','Selected cards and lorebook entries are read when this character responds, regardless of trigger keys. Empty selection uses ordinary context. Saved for this contact.'):L('Выбери, откуда брать факты. При генерации читается актуальное содержимое источников.','Choose the facts to use. Generation reads the current source content.'))+'</p><div data-ps-rows></div><div class="gp-ps-add"><select data-ps-kind aria-label="'+L('Тип источника','Source type')+'">'+types.filter(([t])=>!character||t==='card'||t==='entry').map(([t,ru,en])=>'<option value="'+t+'">'+L(ru,en)+'</option>').join('')+'</select><button type="button" data-ps-add aria-label="'+L('Добавить источник','Add source')+'"><i class="fa-solid fa-plus"></i></button></div><button type="button" class="gp-profile-primary" data-ps-generate '+(character?'hidden':'')+'><i class="fa-solid fa-wand-magic-sparkles"></i> '+L('Заполнить профиль по источникам','Fill profile from sources')+'</button><small data-ps-status role="status"></small></div></details>';}
export function applyProfileTheme(surface){
 if(!surface)return;
 surface.classList.add('gp-profile-surface');
 const phone=document.getElementById('gp-phone');
 const probe=document.createElement('span');probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;background-color:var(--gp-home-sheet-bg,#26232a);';
 (phone||surface).append(probe);
 const bg=getComputedStyle(probe).backgroundColor;probe.remove();
 let rgb=[38,35,42];try{const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});ctx.fillStyle='#26232a';ctx.fillRect(0,0,1,1);ctx.fillStyle=bg;ctx.fillRect(0,0,1,1);const p=ctx.getImageData(0,0,1,1).data;if(p[3])rgb=[p[0],p[1],p[2]];}catch{}
 const ink=profileInk(rgb);const field=rgb.map(v=>Math.round(v*.94+(ink==='#ffffff'?255:0)*.06));const safeField=profileInk(field)===ink?field:rgb;surface.style.setProperty('--gp-profile-field','rgb('+safeField.join(',')+')');surface.style.setProperty('--gp-profile-bg','rgb('+rgb.join(',')+')');surface.style.setProperty('--gp-profile-ink',ink);surface.style.setProperty('--gp-profile-on-ink',ink==='#ffffff'?'#171717':'#ffffff');surface.style.colorScheme=ink==='#ffffff'?'dark':'light';
}
export function bindProfileSources(host,{key,name,mode='social',apply,defaultPersona=false,character=false,deferred=false}){
 const panel=host.querySelector('.gp-profile-sources');if(!panel)return;
 const owner=getMeta(),ctx=SillyTavern.getContext(),cards=(ctx.characters||[]).map((card,i)=>({id:profileCardId(card,i),name:String(card?.name||card?.data?.name||''),card})).filter(x=>x.name);
 const getName=()=>String(typeof name==='function'?name():name||'').trim();
 const live=()=>getMeta()===owner&&panel.isConnected;
 const saved=!deferred&&owner.profileSources&&Object.hasOwn(owner.profileSources,key)?owner.profileSources[key]:null;
 const exact=cards.filter(x=>x.name.normalize('NFKC').toLowerCase()===getName().normalize('NFKC').toLowerCase());
 let rows=normalizeProfileSources(saved??(character?[]:defaultPersona?[{type:'persona'}]:exact.length===1?[{type:'card',card:exact[0].id}]:[])).filter(r=>!character||r.type==='card'||r.type==='entry');
 const status=panel.querySelector('[data-ps-status]'),list=panel.querySelector('[data-ps-rows]'),generate=panel.querySelector('[data-ps-generate]'),add=panel.querySelector('[data-ps-add]');
 if(character)generate.hidden=true;
 const report=(text,error=false)=>{status.textContent=text;status.classList.toggle('is-error',error);};
 let wi=null,busy=false,started=false;
 const bookCache=new Map();
 async function worldModule(){if(!wi)wi=await import('../../../world-info.js');return wi;}
 async function book(name){const mod=await worldModule();if(!Array.isArray(mod.world_names)||!mod.world_names.includes(name))throw Error(L('Лорбук не найден: ','Lorebook not found: ')+name);return profileEntries(await mod.loadWorldInfo(name));}
 function store(){if(!live()||deferred)return;if(!owner.profileSources||typeof owner.profileSources!=='object'||Array.isArray(owner.profileSources))owner.profileSources={};Object.defineProperty(owner.profileSources,key,{value:normalizeProfileSources(rows),writable:true,configurable:true,enumerable:true});saveMeta();}
 function options(select,items,current,placeholder){select.replaceChildren(new Option(placeholder,''));for(const [value,title] of items)select.add(new Option(title,value));if(current&&!items.some(x=>x[0]===current))select.add(new Option(current+' · '+L('не найдено','missing'),current));select.value=current||'';}
 async function entriesFor(row,select){const selected=row.book;if(!selected){options(select,[],'',L('Сначала выбери лорбук','Select a lorebook first'));return;}select.disabled=true;try{if(!bookCache.has(selected))bookCache.set(selected,await book(selected));if(!live()||row.book!==selected||!select.isConnected)return;options(select,bookCache.get(selected).map(x=>[x.id,x.title]),row.entry,L('Выбери запись','Choose entry'));}catch(e){if(live())report(String(e.message||e),true);}finally{if(select.isConnected&&row.book===selected)select.disabled=busy;}}
 async function populateBook(row,select,entrySelect){try{const mod=await worldModule();if(!live()||!select.isConnected)return;options(select,(mod.world_names||[]).map(n=>[n,n]),row.book,L('Выбери лорбук','Choose lorebook'));if(entrySelect)await entriesFor(row,entrySelect);}catch(e){if(live())report(String(e.message||e),true);}}
 function draw(){
  list.replaceChildren();panel.querySelector('[data-ps-count]').textContent=String(rows.length);
  for(const [index,row] of rows.entries()){
   const el=document.createElement('div');el.className='gp-ps-row';el.innerHTML='<div class="gp-ps-row-head"><b>'+label(row.type)+'</b><button type="button" data-remove aria-label="'+L('Удалить источник','Remove source')+'">×</button></div>';
   el.querySelector('[data-remove]').onclick=()=>{rows.splice(index,1);store();draw();};
   if(row.type==='card'){const sel=document.createElement('select');sel.setAttribute('aria-label',label(row.type));options(sel,cards.map(x=>[x.id,x.name]),row.card,L('Выбери карточку','Choose card'));sel.onchange=()=>{row.card=sel.value;store();};el.append(sel);}
   if(row.type==='entry'||row.type==='world'){
    const sel=document.createElement('select');sel.setAttribute('aria-label',L('Лорбук','Lorebook'));options(sel,[],row.book,L('Загружаю список…','Loading books…'));el.append(sel);
    const entry=row.type==='entry'?document.createElement('select'):null;if(entry){entry.setAttribute('aria-label',L('Запись','Entry'));options(entry,[],row.entry,L('Выбери запись','Choose entry'));entry.onchange=()=>{row.entry=entry.value;store();};el.append(entry);}
    if(entry){
      const plus=document.createElement('button');plus.type='button';plus.className='gp-ps-same-book';plus.textContent='+';plus.title=L('Добавить ещё запись из этого лорбука','Add another entry from this lorebook');plus.setAttribute('aria-label',plus.title);plus.disabled=busy||!row.book||rows.length>=12;
      el.querySelector('.gp-ps-row-head').insertBefore(plus,el.querySelector('[data-remove]'));
      plus.onclick=()=>{if(busy||!row.book||rows.length>=12||!live())return;rows.splice(index+1,0,normalizeProfileSources([{type:'entry',book:row.book}])[0]);store();draw();const next=list.children[index+1]?.querySelector('select[aria-label="'+L('Запись','Entry')+'"]');next?.focus();};
      sel.addEventListener('change',()=>{plus.disabled=busy||!row.book||rows.length>=12;});
    }
    sel.onchange=()=>{row.book=sel.value;row.entry='';store();if(entry)void entriesFor(row,entry);const plus=el.querySelector('.gp-ps-same-book');if(plus)plus.disabled=busy||!row.book||rows.length>=12;};
    list.append(el);void populateBook(row,sel,entry);continue;
   }
   if(row.type==='custom'){const area=document.createElement('textarea');area.rows=3;area.maxLength=12000;area.placeholder=L('Факты о персонаже или мире…','Facts about the character or world…');area.value=row.text;area.oninput=()=>{row.text=area.value;};area.onchange=store;el.append(area);}
   list.append(el);
  }
  add.disabled=busy||rows.length>=12;generate.disabled=busy||!rows.length;
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&!started){started=true;draw();}});
 panel.querySelector('[data-ps-count]').textContent=String(rows.length);
 add.onclick=()=>{if(busy||rows.length>=12)return;rows.push(normalizeProfileSources([{type:panel.querySelector('[data-ps-kind]').value}])[0]);store();draw();};
 async function resolveRows(){
  const sources=[];
  for(const row of normalizeProfileSources(rows)){
   let content='',title=label(row.type);
   if(row.type==='card'){const card=cards.find(x=>x.id===row.card);if(!card)throw Error(L('Выбери карточку персонажа','Choose a character card'));content=profileCardText(card.card);title+=': '+card.name;}
   if(row.type==='persona'){const value=ctx.substituteParams?.('{{persona}}')||ctx.personaDescription||'';content=value==='{{persona}}'?'':value;title+=': '+String(ctx.name1||'');}
   if(row.type==='custom')content=row.text;
   if(row.type==='entry'||row.type==='world'){
    if(!row.book)throw Error(L('Выбери лорбук','Choose a lorebook'));
    const entries=await book(row.book);title+=': '+row.book;
    if(row.type==='entry'){const entry=entries.find(x=>x.id===row.entry);if(!entry)throw Error(L('Выбери запись лорбука','Choose a lorebook entry'));content=entry.content;title+=' / '+entry.title;}
    else content=entries.filter(x=>!x.disabled).map(x=>x.title+'\n'+x.content).join('\n\n');
   }
   if(!live())throw Object.assign(Error('Chat changed'),{name:'AbortError'});
   content=stripThink(String(content||'')).trim();if(!content)throw Error(L('Пустой источник: ','Empty source: ')+title);
   sources.push({title,content});
  }
  if(JSON.stringify(sources).length>60000)throw Error(L('Источники слишком объёмные. Выбери отдельные записи или меньше лорбуков.','Sources are too large. Select individual entries or fewer books.'));
  return sources;
 }
 generate.onclick=async()=>{
  if(busy||!live())return;const target=getName();if(!target){report(L('Сначала введи имя','Enter a name first'),true);return;}
  store();busy=true;const controls=[...panel.querySelectorAll('button,select,textarea')];controls.forEach(x=>x.disabled=true);report(L('Читаю источники…','Reading sources…'));
  try{const sources=await resolveRows();if(!live())return;report(L('Модель составляет профиль…','Model is writing the profile…'));const result=await generateProfileFromSources(target,mode,sources);if(!live()||getName()!==target)return;apply(result);report(L('Готово. Проверь текст и сохрани профиль.','Ready. Review the text and save the profile.'));}
  catch(e){if(live())report(String(e.message||e),true);}
  finally{busy=false;if(live()){controls.forEach(x=>x.disabled=false);add.disabled=rows.length>=12;generate.disabled=!rows.length;}}
 };
 if(panel.open){started=true;draw();}
 return {store,getRows:()=>normalizeProfileSources(rows)};
}
