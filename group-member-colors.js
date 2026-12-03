import {contrast} from './settings-palette.js';
export const GROUP_REPLY_LIMIT=10;
const palette=['#bd596e','#397b9d','#53845a','#865db0','#b17a35','#3c8c88','#c26937','#6377bc','#a85491','#758037','#507b9a','#a35a49'];
export function validMemberColor(value){return /^#[0-9a-f]{6}$/i.test(String(value||''))?String(value).toLowerCase():'';}
export function defaultMemberColor(key){let h=2166136261;for(const ch of String(key||'?'))h=Math.imul(h^ch.codePointAt(0),16777619);return palette[(h>>>0)%palette.length];}
export function memberColor(colors,key){return validMemberColor(colors&&Object.hasOwn(colors,key)?colors[key]:'')||defaultMemberColor(key);}
export function normalizeMemberColors(colors){return Object.fromEntries(Object.entries(colors||{}).filter(([k,v])=>k&&validMemberColor(v)).map(([k,v])=>[k,validMemberColor(v)]));}

function memberRgb(value){
 const hex=validMemberColor(value);
 if(hex)return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const rgb=String(value||'').trim().match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
 if(rgb)return rgb.slice(1).map(n=>Math.max(0,Math.min(255,Number(n))));
 return null;
}
const mixMemberRgb=(a,b,t)=>a.map((v,i)=>Math.round(v*(1-t)+b[i]*t));
export function groupBubbleBase(theme,incoming,opacity=1){
 const bg=memberRgb(theme)||[38,35,42],custom=memberRgb(incoming);
 return custom?mixMemberRgb(bg,custom,Number.isFinite(opacity)?Math.max(0,Math.min(1,opacity)):1):bg;
}
export function memberBubblePalette(base,color){
 const chosen=memberRgb(color)||memberRgb(defaultMemberColor(''));
 // Strong enough to identify the sender at a glance, but still grounded in the chat theme.
 const bg=mixMemberRgb(base,chosen,.46);
 const ink=contrast(bg,[0,0,0])>=contrast(bg,[255,255,255])?[0,0,0]:[255,255,255];
 const border=mixMemberRgb(bg,ink,.12);
 const css=rgb=>'rgb('+rgb.join(',')+')';
 return {background:css(bg),ink:css(ink),border:css(border),rgb:bg,inkRgb:ink};
}
