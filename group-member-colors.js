export const GROUP_REPLY_LIMIT=10;
const palette=['#bd596e','#397b9d','#53845a','#865db0','#b17a35','#3c8c88','#c26937','#6377bc','#a85491','#758037','#507b9a','#a35a49'];
export function validMemberColor(value){return /^#[0-9a-f]{6}$/i.test(String(value||''))?String(value).toLowerCase():'';}
export function defaultMemberColor(key){let h=2166136261;for(const ch of String(key||'?'))h=Math.imul(h^ch.codePointAt(0),16777619);return palette[(h>>>0)%palette.length];}
export function memberColor(colors,key){return validMemberColor(colors&&Object.hasOwn(colors,key)?colors[key]:'')||defaultMemberColor(key);}
export function normalizeMemberColors(colors){return Object.fromEntries(Object.entries(colors||{}).filter(([k,v])=>k&&validMemberColor(v)).map(([k,v])=>[k,validMemberColor(v)]));}
