import {getMeta,saveMeta,phoneActivityAllowed,isPhoneAppInstalled,getSettings} from './state.js';
import {getBank,fmtMoney} from './bank.js';
import {getUserName,getUserHandle,compressImage,generatePostImage,cancelImageGen} from './social.js';
import {chooseImageRepeat} from './phone-image-actions.js';
import {rpToday} from './plans.js';
import {getAtelier,atelierMoney,atelierBusy,tickAtelier,createAtelierEntry,replyAtelier,setAtelierOrder,refreshAtelierFeedback} from './atelier.js';
const views=new WeakMap();
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function icon(name){return `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;}
function money(v){return esc(fmtMoney(v||0));}
export function renderAtelier(screen,api){
 const owner=getMeta(),s=getAtelier();
 let v=views.get(owner);if(!v){v={tab:'page',detail:'',form:false,settings:false};views.set(owner,v);}
 if(!v.imageJobs)v.imageJobs=new Map();
 const current=()=>getMeta()===owner&&screen.dataset.phoneView==='atelier'&&api.isOpen();
 const redraw=()=>{if(current()){v.forceRender=true;api.render();}};
 if((v.form||v.settings)&&screen.querySelector('.gp-atelier-shell')&&!v.forceRender)return;
 v.forceRender=false;
 const notice=(e)=>api.toast(String(e?.message||e).slice(0,160),'fa-circle-exclamation');
 const refresh=async(force=false)=>{
   if(!current()||v.running||!phoneActivityAllowed()||!isPhoneAppInstalled('atelier')||getSettings().isEnabled===false)return;
   v.running=true;
   try{if(force||s.auto)tickAtelier();api.updateInjection();if(!v.form&&!v.settings)redraw();await refreshAtelierFeedback();}
   catch(e){if(current()&&e?.name!=='AbortError')notice(e);}
   finally{v.running=false;if(!v.form&&!v.settings)redraw();}
 };
 const drawArt=async(p)=>{
  if(!p||v.imageJobs.has(p.id)||!current())return;
  const field=screen.querySelector('[data-art-description]');
  const description=String(field?.value??p.imgDesc??p.description??'').trim().slice(0,2000);
  if(!description){api.toast('Добавь описание изображения');return;}
  p.imgDesc=description;saveMeta();
  const key='atelier:'+p.id,job={status:'Подготовка…',cancelled:false};v.imageJobs.set(p.id,job);redraw();
  const draft={id:p.id,kind:'atelier',ak:'user',author:getUserName(),imgDesc:description,caption:'',framing:'Original artwork, faithful to the described medium and composition',image:p.image||null};
  const version=getSettings().phoneActivityVersion;
  try{
   const options=await chooseImageRepeat(draft,key,screen,'atelier',false);
   if(job.cancelled||!current()||!isPhoneAppInstalled('atelier')||getSettings().phoneActivityVersion!==version)return;
   const src=await generatePostImage(draft,status=>{job.status=String(status||'Рисую…');if(current()&&v.detail===p.id){const el=screen.querySelector('[data-art-status]');if(el)el.textContent=job.status;}},key,{...options,phoneApp:'atelier',useLatestOutfit:false});
   if(job.cancelled||getMeta()!==owner||!isPhoneAppInstalled('atelier')||getSettings().phoneActivityVersion!==version||!s.entries.includes(p))return;
   if(typeof src!=='string'||!src)throw Error('Пустой результат генерации');
   p.image=src;saveMeta();if(current())api.toast('Изображение готово','fa-check');
  }catch(e){if(current()&&!job.cancelled&&!['AbortError','ImageGenCancelled'].includes(e?.name))notice(e);}
  finally{v.imageJobs.delete(p.id);if(!v.form&&!v.settings&&v.detail===p.id)redraw();}
 };
 const go=(tab)=>{v.tab=tab;v.detail='';v.form=false;v.settings=false;redraw();};
 const kindName={post:'Публикация',adopt:'Адопт',ych:'YCH',digital:'Цифровой товар'};
 const person=name=>name==='user'?getUserName():name||'Подписчики';
 const total=Object.values(s.income).reduce((a,b)=>a+(Number(b)||0),0);
 const avatar=(name)=>`<span class="gp-at-avatar">${esc((name||'?').slice(0,1).toUpperCase())}</span>`;
 const media=p=>p.image?`<img class="gp-at-art" src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy">`:`<div class="gp-at-placeholder">${icon('image')}<span>${esc((p.imgDesc||p.description||'').slice(0,90)||'Работа')}</span></div>`;
 const card=(p,compact=false)=>`<article class="gp-at-card ${compact?'gp-at-compact':''}" data-open="${esc(p.id)}">${media(p)}<div class="gp-at-pad"><small>${esc(kindName[p.kind])}${p.archived?' · Архив':''}</small><b>${esc(p.title)}</b>${compact?'':`<p>${esc(p.description)}</p>`}${p.kind!=='post'?`<div class="gp-at-line"><strong>${money(p.price)}</strong><small>${p.stock===0?'Продано':p.stock>0?'Осталось '+p.stock:'В продаже'}</small></div>`:''}<div class="gp-at-line gp-at-meta"><span>${icon('heart')} ${p.likes||0}</span><span>${icon('comment')} ${p.comments?.length||0}</span>${p.tips?`<span>${icon('mug-hot')} ${money(p.tips)}</span>`:''}</div></div></article>`;
 const inputMoney=(name,value)=>`<input name="${name}" type="number" min="0" max="1000000000" step="any" value="${esc(value||0)}">`;
 const typeLabels={attention:'Реакция на работу',sale:'Покупка',tip:'Чаевые',subscribe:'Новый подписчик',renew:'Продление подписок',request:'Новая заявка',complete:'Заказ выполнен'};
 let content='';
 if(v.settings){
  content=`<form class="gp-at-form" data-settings><h3>Моя страница</h3><label>Название<input name="name" maxlength="80" value="${esc(s.name||getUserName())}"></label><label>Описание<textarea name="bio" maxlength="500" rows="3">${esc(s.bio||'')}</textarea></label><h3>Доход и деятельность</h3><label>Тип заказов<input name="serviceTitle" maxlength="80" placeholder="Например, портрет персонажа" value="${esc(s.serviceTitle||'')}"></label><label>Цена заказа · ${money(0)}${inputMoney('servicePrice',s.servicePrice)}</label><label>Обычные чаевые (0 = отключено)${inputMoney('tip',s.tip)}</label><label>Подписка / игровой месяц (0 = отключено)${inputMoney('fee',s.fee)}</label><label>Выполнение заказов<select name="mode">${[['manual','Ручное'],['semi','После принятия — по игровому времени'],['auto','За кадром']].map(([k,t])=>`<option value="${k}" ${s.mode===k?'selected':''}>${t}</option>`).join('')}</select></label><label>Срок работы, игровых дней<input name="workDays" type="number" min="1" max="30" value="${s.workDays||2}"></label><h3>Цель поддержки</h3><label>Название<input name="goalTitle" maxlength="80" value="${esc(s.goalTitle||'')}"></label><label>Сумма цели${inputMoney('goalAmount',s.goalAmount)}</label><label class="gp-at-check"><input name="auto" type="checkbox" ${s.auto?'checked':''}> Активность при открытии приложения</label><label class="gp-at-check"><input name="tipsEnabled" type="checkbox" ${s.tipsEnabled?'checked':''}> Чаевые</label><label class="gp-at-check"><input name="salesEnabled" type="checkbox" ${s.salesEnabled?'checked':''}> Автоматические продажи</label><small>Без установленной даты RP периодические платежи не начисляются. Суммы задаются в валюте банка. Автоматический режим не пишет посты за персону.</small><button class="gp-at-primary" type="submit">Сохранить</button></form>`;
 }else if(v.form){
  content=`<form class="gp-at-form" data-create><h3>Новая работа</h3><label>Тип<select name="kind">${Object.entries(kindName).map(([k,t])=>`<option value="${k}" ${v.tab==='shop'&&k==='adopt'?'selected':''}>${t}</option>`).join('')}</select></label><label>Название<input name="title" required maxlength="100" placeholder="Лесной почтальон"></label><label>Описание / подпись<textarea name="description" rows="4" maxlength="1200" placeholder="Что нарисовано или сделано?"></textarea></label><label>Описание изображения для генерации<textarea name="imgDesc" rows="3" maxlength="2000" placeholder="Что изображено, стиль, композиция, детали…"></textarea></label><label>Или загрузить готовое изображение<input name="image" type="file" accept="image/*"></label><label data-price>Цена${inputMoney('price',0)}</label><label data-stock>Слоты YCH<input name="stock" type="number" min="1" max="50" value="1"></label><button class="gp-at-primary" type="submit">${icon('plus')} Опубликовать</button><small>После публикации можно нарисовать работу по описанию, как в других приложениях телефона. Уникальный адопт имеет один экземпляр.</small></form>`;
 }else if(v.detail){
  const p=s.entries.find(x=>x.id===v.detail);
  if(p){
   content=`${card(p)}<section class="gp-at-card gp-at-pad gp-at-image-tools"><label>Описание изображения<textarea data-art-description maxlength="2000" rows="3" ${v.imageJobs.has(p.id)?'disabled':''} placeholder="Что изображено, стиль, композиция…">${esc(p.imgDesc||p.description||'')}</textarea></label>${v.imageJobs.has(p.id)?`<div class="gp-at-line"><small data-art-status role="status">${esc(v.imageJobs.get(p.id).status)}</small><button data-action="stop-art">${icon('stop')} Остановить</button></div>`:`<button class="gp-at-primary" data-action="draw-art">${icon(p.image?'arrows-rotate':'wand-magic-sparkles')} ${p.image?'Перерисовать':'Нарисовать'}</button>`}<small>Используются настройки изображений телефона. Генерация не начисляет деньги и не меняет статус продажи.</small></section><div class="gp-at-line"><h3>Комментарии и отзывы</h3><button data-archive="${esc(p.id)}">${p.archived?'Вернуть':'В архив'}</button></div>${(p.comments||[]).map(c=>`<div class="gp-at-person">${avatar(person(c.author))}<div><b>${esc(person(c.author))}</b>${c.tip?` <small class="gp-at-positive">+${money(c.tip)}</small>`:''}${c.review?' <small>Покупатель</small>':''}<p>${esc(c.text)}</p></div></div>`).join('')||'<div class="gp-at-empty">Пока тихо.</div>'}<form class="gp-at-form" data-reply="${esc(p.id)}"><textarea name="text" rows="2" maxlength="500" placeholder="Ответить..."></textarea><button class="gp-at-primary" type="submit">Ответить</button></form>`;
  }else v.detail='';
 }
 if(!v.settings&&!v.form&&!v.detail){
  if(v.tab==='page'){
   content=`<section class="gp-at-profile"><div class="gp-at-cover">${icon('palette')} <span>creative space</span></div><div class="gp-at-pad"><div class="gp-at-line">${avatar(s.name||getUserName())}<div class="gp-at-grow"><b>${esc(s.name||getUserName())}</b><small>@${esc(getUserHandle().replace(/^@/,''))}</small></div><button data-action="settings" title="Настройки страницы">${icon('gear')}</button></div><p>${esc(s.bio||'Моё маленькое творческое пространство.')}</p><div class="gp-at-stats"><div><strong>${s.followers}</strong><small>Читатели</small></div><div><strong>${s.paid}</strong><small>Поддерживают</small></div><div><strong>${money(total)}</strong><small>Заработано</small></div></div></div></section><button class="gp-at-primary" data-action="new">${icon('plus')} Опубликовать</button>${s.goalAmount>0?`<section class="gp-at-card gp-at-pad"><div class="gp-at-line"><b>${esc(s.goalTitle||'Цель поддержки')}</b><small>${money(s.goalRaised)} / ${money(s.goalAmount)}</small></div><progress max="${s.goalAmount}" value="${s.goalRaised}"></progress></section>`:''}${s.entries.filter(p=>!p.archived).map(p=>card(p)).join('')||'<div class="gp-at-empty">Здесь будут твои работы. Начни с публикации или открой настройки страницы.</div>'}`;
  }else if(v.tab==='shop'){
   content=`<div class="gp-at-line"><h3>Моя витрина</h3><button data-action="new">${icon('plus')} Товар</button></div><div class="gp-at-grid">${s.entries.filter(p=>p.kind!=='post').map(p=>card(p,true)).join('')}</div>${!s.entries.some(p=>p.kind!=='post')?'<div class="gp-at-empty">Выставляй адоптов, YCH и цифровые товары.</div>':''}<div class="gp-at-card gp-at-pad"><b>${s.servicePrice>0?'Принимаю заказы':'Заказы закрыты'}</b><small>${s.servicePrice>0?esc(s.serviceTitle||'Творческий заказ')+' · '+money(s.servicePrice):'Настрой вид и цену услуги'}</small><button data-action="settings">Настроить</button></div>`;
  }else if(v.tab==='orders'){
   content=`<h3>Заказы</h3>${s.orders.map(o=>`<article class="gp-at-card gp-at-pad"><div class="gp-at-line">${avatar(o.author)}<div class="gp-at-grow"><b>${esc(o.author)}</b><small>${esc(({new:'Новая заявка',working:'В работе',done:'Готово',declined:'Отклонено'})[o.status])}</small></div><strong>${money(o.price)}</strong></div><b>${esc(o.title)}</b><p>${esc(o.brief||'Описание появится после обновления активности.')}</p>${o.status==='new'?`<div class="gp-at-line"><button data-order="${esc(o.id)}" data-status="working">Принять</button><button data-order="${esc(o.id)}" data-status="declined">Отклонить</button></div>`:o.status==='working'?`<button class="gp-at-primary" data-order="${esc(o.id)}" data-status="done">Отметить готовым</button>`:o.review?`<small>Отзыв</small><p>${esc(o.review)}</p>`:''}</article>`).join('')||'<div class="gp-at-empty">Заявок пока нет. Укажи цену услуги в настройках.</div>'}`;
  }else if(v.tab==='activity'){
   content=`<h3>Активность</h3>${s.events.map(e=>`<article class="gp-at-person">${avatar(e.author)}<div><div class="gp-at-line"><b>${esc(person(e.author))}</b>${e.amount&&e.kind!=='request'?`<strong class="gp-at-positive">+${money(e.amount)}</strong>`:''}</div><small>${esc(typeLabels[e.kind]||e.kind)}${e.title?' · '+esc(e.title):''}${e.day?' · '+esc(e.day):''}</small>${e.text?`<p>${esc(e.text)}</p>`:''}${e.target&&s.entries.some(p=>p.id===e.target)?`<button data-open="${esc(e.target)}">Открыть работу</button>`:''}</div></article>`).join('')||'<div class="gp-at-empty">Новая активность появится после публикаций и игровых дней.</div>'}<h3>Постоянные читатели</h3>${s.people.map(p=>`<div class="gp-at-person">${avatar(p.name)}<div><b>${esc(p.name)}</b><small>${p.comments||0} комм. · ${p.purchases||0} покупок · ${money(p.spent)}</small></div></div>`).join('')}`;
  }else{
   content=`<section class="gp-at-card gp-at-pad"><small>Заработано всего</small><strong class="gp-at-big">${money(total)}</strong><hr><small>На банковском счёте</small><strong class="gp-at-big">${money(getBank().balance)}</strong><button data-action="bank">${icon('wallet')} Открыть банк</button></section><h3>Источники дохода</h3>${Object.entries({sales:'Продажи',orders:'Заказы',tips:'Чаевые',subscriptions:'Подписка'}).map(([key,title])=>`<div class="gp-at-card gp-at-pad"><div class="gp-at-line"><b>${title}</b><span>${money(s.income[key])}</span></div><progress max="${total||1}" value="${s.income[key]||0}"></progress></div>`).join('')}<section class="gp-at-card gp-at-pad"><b>Подписка</b><span>${s.paid} платных · ${money(s.fee)} / игровой месяц</span><small>Последний расчёт: ${esc(s.lastDay||'дата не установлена')}</small></section>`;
  }
 }
 const tabs=[['page','house','Страница'],['shop','bag-shopping','Витрина'],['orders','clipboard-list','Заказы'],['activity','heart','События'],['income','wallet','Доход']];
 const oldScroll=screen.querySelector('.gp-at-feed')?.scrollTop||0;
 screen.innerHTML=`<div class="gp-atelier-shell"><header class="gp-header gp-at-header"><button class="gp-iconbtn" data-action="back" aria-label="Назад">${icon('chevron-left')}</button><div class="gp-title gp-at-title">Atelier<span>.</span></div><button class="gp-iconbtn" data-action="refresh" ${atelierBusy()?'disabled':''} title="Обновить активность">${icon(atelierBusy()?'spinner':'arrows-rotate')}</button><button class="gp-iconbtn" data-action="new" title="Новая публикация">${icon('plus')}</button></header><main class="gp-at-feed">${content}</main><nav class="gp-at-nav">${tabs.map(([k,i,t])=>`<button data-tab="${k}" class="${v.tab===k?'active':''}">${icon(i)}<span>${t}</span></button>`).join('')}</nav></div>`;
 const feed=screen.querySelector('.gp-at-feed');if(feed)feed.scrollTop=v.resetScroll?0:oldScroll;v.resetScroll=false;
 const form=screen.querySelector('[data-create]');
 if(form){const update=()=>{const k=form.elements.kind.value;form.querySelector('[data-price]').hidden=k==='post';form.querySelector('[data-stock]').hidden=k!=='ych';};form.elements.kind.onchange=update;update();}
 const shell=screen.querySelector('.gp-atelier-shell');
 const artField=shell.querySelector('[data-art-description]');
 if(artField)artField.addEventListener('input',()=>{if(current()){const p=s.entries.find(x=>x.id===v.detail);if(p){p.imgDesc=artField.value.slice(0,2000);}}});
 if(artField)artField.addEventListener('change',()=>{if(current())saveMeta();});
 shell.addEventListener('click',e=>{
  const b=e.target.closest('[data-action],[data-tab],[data-open],[data-order],[data-archive]');if(!b||!current())return;
  if(b.dataset.tab){v.resetScroll=true;go(b.dataset.tab);return;}
  if(b.dataset.open){v.detail=b.dataset.open;v.form=v.settings=false;v.resetScroll=true;redraw();return;}
  if(b.dataset.archive){const p=s.entries.find(x=>x.id===b.dataset.archive);if(p){p.archived=!p.archived;saveMeta();redraw();}return;}
  if(b.dataset.order){try{setAtelierOrder(b.dataset.order,b.dataset.status);api.updateInjection();redraw();if(b.dataset.status==='done')refresh(false);}catch(err){notice(err);}return;}
  switch(b.dataset.action){
   case 'back':if(v.detail||v.form||v.settings)go(v.tab);else api.home();break;
   case 'new':v.form=true;v.settings=false;v.detail='';v.resetScroll=true;redraw();break;
   case 'settings':v.settings=true;v.form=false;v.detail='';v.resetScroll=true;redraw();break;
   case 'draw-art':drawArt(s.entries.find(x=>x.id===v.detail));break;
   case 'stop-art':{const job=v.imageJobs.get(v.detail);if(job){job.cancelled=true;job.status='Останавливаю…';cancelImageGen('atelier:'+v.detail);redraw();}break;}
   case 'bank':api.bank();break;
   case 'refresh':if(v.form||v.settings){api.toast('Сначала сохрани изменения');return;}refresh(true);break;
  }
 });
 shell.addEventListener('submit',async e=>{
  e.preventDefault();if(!current())return;const f=e.target,fd=new FormData(f);
  try{
   if(f.hasAttribute('data-settings')){
    for(const k of ['name','bio','serviceTitle','goalTitle'])s[k]=String(fd.get(k)||'').trim().slice(0,k==='bio'?500:80);
    for(const k of ['servicePrice','tip','fee','goalAmount'])s[k]=atelierMoney(fd.get(k));
    for(const k of ['auto','tipsEnabled','salesEnabled'])s[k]=fd.has(k);
    s.mode=['manual','semi','auto'].includes(fd.get('mode'))?fd.get('mode'):'semi';s.workDays=Math.max(1,Math.min(30,Math.floor(Number(fd.get('workDays'))||2)));
    saveMeta();go(v.tab);return;
   }
   if(f.hasAttribute('data-create')){
    const submit=f.querySelector('[type=submit]');submit.disabled=true;
    try{const file=fd.get('image');const image=file?.size?await compressImage(file,720,.78):null;if(!current()||!f.isConnected)return;
     const p=createAtelierEntry({kind:fd.get('kind'),title:fd.get('title'),description:fd.get('description'),imgDesc:fd.get('imgDesc'),price:fd.get('price'),stock:fd.get('stock'),image});v.form=false;v.detail=p.id;v.resetScroll=true;redraw();if(s.auto)refresh(false);
    }finally{submit.disabled=false;}return;
   }
   if(f.dataset.reply){replyAtelier(f.dataset.reply,fd.get('text'));redraw();}
  }catch(err){notice(err);}
 });
 // Once per RP day / fresh listing; no timer, and never while editing.
 if(s.auto&&!v.form&&!v.settings&&!atelierBusy()&&!v.running&&phoneActivityAllowed()&&getSettings().isEnabled!==false){
  const day=rpToday(),needs=(!s.lastDay&&!!day)||day>s.lastDay||s.entries.some(p=>!p.started&&!p.archived);
  const signature=day+':'+s.entries.filter(p=>!p.started&&!p.archived).map(p=>p.id).join(',');
  if(needs&&!v.scheduled&&v.lastAttempt!==signature){v.lastAttempt=signature;v.scheduled=true;Promise.resolve().then(()=>{v.scheduled=false;if(current())refresh(false);});}
 }
}
