// Literal block delimiters and constrained placeholders; never execute user regex.
export const defaultSmsMarkers={enabled:false,every:2,start:'>',end:'\\n',template:'{time} | {name}: {text}'};
const decode=v=>String(v??'').slice(0,512).replace(/\\n/g,'\n').replace(/\\t/g,'\t');
const escape=v=>v.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');
export function smsMarkerConfig(raw={}){return {...defaultSmsMarkers,...raw,enabled:raw.enabled===true,every:Number(raw.every)===1?1:2};}
function clean(s){return String(s??'').replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'').replace(/<!--\s*tel:[\s\S]*?-->/gi,'');}
function plain(s){return s.replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/\*{1,3}|_{2,3}/g,'').replace(/^[ \t]*>[ \t]*/gm,'');}
export function compileSmsTemplate(value){
 const t=plain(decode(value)).trim(),parts=t.split(/(\{(?:time|name|to|text)\})/g),fields=parts.filter(p=>/^\{(?:time|name|to|text)\}$/.test(p));
 if(!fields.includes('{name}')||!fields.includes('{time}')||!fields.includes('{text}')||new Set(fields).size!==fields.length||!t.endsWith('{text}'))throw Error('Нужны {time}, {name}, {text} в конце; {to} необязателен.');
 const capture={'{time}':'(?<time>(?:[01]?\\d|2[0-3]):[0-5]\\d)','{name}':'(?<name>[^\\r\\n:|<>]{1,100}?)','{to}':'(?<to>[^\\r\\n:|<>]{1,100}?)','{text}':''};
 const pattern=parts.map(p=>Object.hasOwn(capture,p)?capture[p]:escape(p).replace(/\s+/g,'[ \\t\\n]*')).join('');
 return new RegExp('(?:^|\\n)[ \\t]*'+pattern,'gu');
}
function blocks(text,start,end){
 if(!start||!end||start===end)return [];
 const out=[];let cursor=0;
 while(cursor<text.length&&out.length<100){
  const at=text.indexOf(start,cursor);if(at<0)break;
  const from=at+start.length;
  // Markdown quote marker is only a marker at the beginning of a line, not HTML.
  if(start==='>'&&!/^[ \t]*$/.test(text.slice(text.lastIndexOf('\n',at-1)+1,at))){cursor=from;continue;}
  let stop=text.indexOf(end,from);
  if(stop<0){if(end==='\n')stop=text.length;else break;}
  out.push({text:text.slice(from,stop),offset:from});cursor=stop+end.length;
 }return out;
}
export function parseMarkedSms(raw,settings){
 const cfg=smsMarkerConfig(settings),pattern=compileSmsTemplate(cfg.template),out=[];
 for(const block of blocks(clean(raw),decode(cfg.start),decode(cfg.end))){
  const body=plain(block.text).trim(),matches=[...body.matchAll(pattern)];
  for(let i=0;i<matches.length;i++){
   const m=matches[i],value=body.slice(m.index+m[0].length,matches[i+1]?.index??body.length).trim();
   if(!value)continue;
   const photo=value.match(/\[(?:Фото|Photo)\s*:\s*([^\]]+)\]/iu);
   const name=m.groups.name.trim(),to=m.groups.to?.trim()||'',time=m.groups.time.padStart(5,'0');
   if(!name||!/\p{L}/u.test(name))continue;
   out.push({name,to,time,text:(photo?value.replace(photo[0],''):value).trim().slice(0,2000),photoDesc:photo?photo[1].trim().slice(0,1000):'',offset:block.offset+m.index});
  }
 }
 return out;
}
const signature=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return s.length+':'+(h>>>0).toString(36);};
function sources(message,external){
 const extra=message?.extra||{},raw=extra.ht_raw;
 const all=[message?.mes];
 if(raw?.raw&&(raw.swipe==null||raw.swipe===(message.swipe_id??0))&&clean(raw.raw).trim()===clean(message.mes).trim())all.push(raw.raw);
 if(external)all.push(extra.extblocks,extra.display_text);
 return [...new Set(all.filter(x=>typeof x==='string'&&x.trim()).map(clean))];
}
const sourceKey=(message,external)=>signature(JSON.stringify([message?.swipe_id??0,...sources(message,external)]));
export function markedSmsSnapshot(message,external=true){
 const saved=message?.extra?.glassphoneMarkedSms;
 return saved?.source===sourceKey(message,external)&&Array.isArray(saved.rows)?saved:null;
}
export function buildMarkedSmsSnapshot(message,settings,external=true){
 const cfg=smsMarkerConfig(settings),source=sourceKey(message,external),config=JSON.stringify(cfg),old=message?.extra?.glassphoneMarkedSms;
 if(old?.source===source&&old?.config===config)return old;
 const rows=[],counts=new Map(),oldRows=new Map((old?.rows||[]).map(r=>[r.id,r]));
 for(const [s,raw] of sources(message,external).entries()){
  const local=new Map();
  for(const row of parseMarkedSms(raw,cfg)){
   const content=JSON.stringify([row.name.toLowerCase(),row.to.toLowerCase(),row.time,row.text,row.photoDesc]),n=(local.get(content)||0)+1;local.set(content,n);
   if(n<=(counts.get(content)||0))continue;
   const id=signature(content)+':'+n,prev=oldRows.get(id);
   rows.push({...row,id,offset:row.offset+s*1000000,...(prev?.img?{img:prev.img}:{})});
  }
  for(const [k,n] of local)counts.set(k,Math.max(n,counts.get(k)||0));
 }
 return {source,config,rows};
}
export function recentSmsPosts(chat,excluded=()=>false){
 const picked=[];let count=0;
 for(let i=chat.length-1;i>=0;i--){const m=chat[i];if(!m?.mes||m.is_system||excluded(m))continue;count++;if(picked.length<2)picked.push({message:m,index:i});}
 return {count,picked:picked.reverse()};
}
