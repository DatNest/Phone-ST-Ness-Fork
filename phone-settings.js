import { lang } from './i18n.js';
import { applySettingsPalette } from './settings-palette.js';
import { getMeta, getRpDateTime } from './state.js';
import { openCurrencyPicker } from './currency-picker.js';
import { getBank } from './bank.js';
import { currencyInfo } from './currencies.js';
const L=(ru,en)=>lang()==='en'?en:ru;
const I=n=>'<i class="fa-solid '+n+'" aria-hidden="true"></i>';
let panel=null;
function storage(){
    let node=document.getElementById('gp-settings-storage');
    if(!node){node=document.createElement('div');node.id='gp-settings-storage';node.hidden=true;document.body.appendChild(node);}
    return node;
}
// Keep one set of bound controls alive between screens, including file pickers and drafts.
export function registerPhoneSettings(node){panel=node;storage().appendChild(node);}
export function parkPhoneSettings(){
    if(!panel||panel.parentElement===storage())return;
    if(panel.contains(document.activeElement))document.activeElement.blur();
    storage().appendChild(panel);
}
function refreshCurrency(screen){const el=screen.querySelector('[data-settings-open="currency"] small');if(el){const info=currencyInfo(getBank().currency);el.textContent=info.name+' · '+info.symbol;}}
function refreshClockControls(){
    if(!panel)return;
    const status=panel.querySelector('#gp-story-clock-status');
    if(!status)return;
    const dt=getRpDateTime();
    const date=Number.isInteger(dt?.year)?`${String(dt.day).padStart(2,'0')}.${String(dt.month).padStart(2,'0')}.${dt.year}`:'не найдена';
    const time=dt?.hours!==undefined?`${String(dt.hours).padStart(2,'0')}:${String(dt.minutes).padStart(2,'0')}`:'не найдено';
    status.textContent=`Дата из RP-постов: ${date} · Время из RP-постов: ${time}`;
}
export function renderPhoneSettings(screen,api){
    const mounted=screen.querySelector('.gp-phone-settings-mount');
    if(mounted)applySettingsPalette(screen.querySelector('.gp-phone-settings'));
    if(mounted){if(panel&&panel.parentElement!==mounted)mounted.appendChild(panel);const check=panel?.querySelector('#gp-set-narrator');if(check)check.checked=!!getMeta().narratorMode;refreshClockControls();refreshCurrency(screen);return;}
    parkPhoneSettings();
    screen.innerHTML='<header class="gp-header"><button type="button" class="gp-iconbtn" id="gp-settings-back" aria-label="'+L('На главный экран','Home')+'">'+I('fa-chevron-left')+'</button><h2>'+L('Настройки','Settings')+'</h2><span class="gp-settings-header-space"></span></header>'+
        '<div class="gp-phone-settings"><div class="gp-phone-settings-links">'+
        [['currency','fa-coins',L('Валюта телефона','Phone currency'),L('Общая для всех приложений в этом чате','Shared by apps in this chat')],['appstore','fa-store',L('App Store','App Store'),L('Установить и удалить приложения','Install and remove apps')],['appearance','fa-palette',L('Оформление телефона','Phone appearance'),L('Тема, иконки и главный экран','Theme, icons and home screen')],['lock','fa-lock',L('Экран блокировки','Lock screen'),L('Часы, дата и отдельные обои','Clock, date and wallpaper')],['chats','fa-comments',L('Оформление переписок','Chat appearance'),L('Общий стандарт обоев и пузырей','Default wallpaper and bubbles')]].map(([id,icon,title,subtitle])=>'<button type="button" data-settings-open="'+id+'"><i class="fa-solid '+icon+'" aria-hidden="true"></i><span><b>'+title+'</b><small>'+subtitle+'</small></span>'+I('fa-chevron-right')+'</button>').join('')+
        '</div><div class="gp-phone-settings-mount"></div></div>';
    screen.querySelector('#gp-settings-back').onclick=api.home;
    screen.querySelector('[data-settings-open="currency"]').onclick=()=>openCurrencyPicker(screen,()=>{api.updateInjection?.();api.render?.();});
    screen.querySelector('[data-settings-open="appstore"]').onclick=api.appstore;
    screen.querySelector('[data-settings-open="appearance"]').onclick=api.appearance;
    screen.querySelector('[data-settings-open="lock"]').onclick=api.lock;
    screen.querySelector('[data-settings-open="chats"]').onclick=api.chats;
    if(panel)screen.querySelector('.gp-phone-settings-mount').appendChild(panel);
    applySettingsPalette(screen.querySelector('.gp-phone-settings'));
    const check=panel?.querySelector('#gp-set-narrator');if(check)check.checked=!!getMeta().narratorMode;
    refreshClockControls();refreshCurrency(screen);
}

