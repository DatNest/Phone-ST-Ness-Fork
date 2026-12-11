// Literal block delimiters and constrained placeholders; never execute user regex.
export const defaultSmsMarkers={enabled:false,every:2,start:'>',end:'\\n',template:'{time} | {name}: {text}'};
const PARSER_REVISION=3;
const spacing=v=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g,' ').replace(/[\u200b\u2060\ufeff]/g,'');
const decode=v=>spacing(String(v??'').slice(0,512).replace(/\\n/g,'\n').replace(/\\t/g,'\t'));
const escape=v=>v.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');
export function smsMarkerConfig(raw={}){raw=raw&&typeof raw==='object'?raw:{};return {...defaultSmsMarkers,...raw,enabled:raw.enabled===true,every:Number(raw.every)===1?1:2};}
function clean(s){return String(s??'').replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'').replace(/<!--\s*tel:[\s\S]*?-->/gi,'');}
function plain(s){return spacing(s.replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;|&#160;|&#8199;|&#8239;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/\*{1,3}|_{2,3}/g,'').replace(/^[ \t]*>[ \t]*/gm,''));}
export function compileSmsTemplate(value){
 const t=plain(decode(value)).trim(),parts=t.split(/(\{(?:time|name|to|date|text)\})/g),fields=parts.filter(p=>/^\{(?:time|name|to|date|text)\}$/.test(p));
 if(!fields.includes('{name}')||!fields.includes('{time}')||!fields.includes('{text}')||new Set(fields).size!==fields.length||!t.endsWith('{text}'))throw Error('Нужны {time}, {name}, {text} в конце; {to} и {date} необязательны.');
 const capture={'{time}':'(?<time>(?:[01]?\\d|2[0-3])[ \\t]*:[ \\t]*[0-5]\\d)','{name}':'(?<name>[^\\r\\n:|<>]{1,100}?)','{to}':'(?<to>[^\\r\\n:|<>]{1,100}?)','{date}':'(?<date>(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[./]\\d{1,2}(?:[./]\\d{4})?))','{text}':''};
 const pattern=parts.map(p=>Object.hasOwn(capture,p)?capture[p]:escape(p).replace(/\s+/g,'[ \\t\\n]*')).join('');
 return new RegExp('(?:^|\\n)[ \\t]*'+pattern,'gu');
}
// Quote mode accepts optional Markdown bold, normal/figure spaces, HTML
// blockquotes, and adjacent quoted lines. It never searches unmarked prose.
function quoteBlocks(text){
 const result=[];let current=null,offset=0;
 const flush=()=>{if(current){result.push(current);current=null;}};
 // Rendered HTML quote mirrors may store each line in a paragraph.
 const input=text.replace(/<!--[\s\S]*?-->/g,m=>m.replace(/[^\n]/g,' '))
  .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote\s*>/gi,(_,body)=>'\n'+plain(body).trim().split('\n').filter(x=>x.trim()).map(x=>'> '+x).join('\n')+'\n');
 for(const line of input.split('\n')){
  const q=/^[ \t]*(?:>|&gt;)[ \t]*/i.exec(line);
  if(q){if(!current)current={text:'',offset:offset+q[0].length};current.text+=(current.text?'\n':'')+line.slice(q[0].length);}
  // Some editors insert a real line break between time and sender.
  else if(current&&/[|｜]\s*$/.test(plain(current.text))&&/^[ \t]*\p{L}[^:\n|<>]{0,99}:/u.test(plain(line)))current.text+='\n'+line;
  else flush();
  offset+=line.length+1;
 }
 flush();return result.slice(0,100);
}
function blocks(text,start,end){
 if(!start||!end||start===end)return [];
 if(/^(?:>|&gt;)[ \t]*(?:\*{1,3}|_{1,3})?[ \t]*$/i.test(start)&&end==='\n')return quoteBlocks(text);
 const out=[];let cursor=0;
 while(cursor<text.length&&out.length<100){
  const at=text.indexOf(start,cursor);if(at<0)break;
  const from=at+start.length;
  if(start==='>'&&!/^[ \t]*$/.test(text.slice(text.lastIndexOf('\n',at-1)+1,at))){cursor=from;continue;}
  let stop=text.indexOf(end,from);
  if(stop<0){if(end==='\n')stop=text.length;else break;}
  out.push({text:text.slice(from,stop),offset:from});cursor=stop+end.length;
 }return out;
}
export function parseSmsDate(value){
 const raw=String(value||'');let year,month,day;
 if(/^\d{4}-/.test(raw))[year,month,day]=raw.split('-').map(Number);
 else [day,month,year]=raw.split(/[./]/).map(Number);
 if(!day||!month||month>12||day>31||(year!==undefined&&(!Number.isInteger(year)||year<1||year>9999)))return null;
 const d=new Date(0);d.setUTCFullYear(year??2000,month-1,day);
 if(d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return null;
 return {day,month,...(year===undefined?{}:{year}),label:String(day).padStart(2,'0')+'.'+String(month).padStart(2,'0')+(year===undefined?'':'.'+year)};
}
export function parseMarkedSms(raw,settings,diagnostic=null){
 const cfg=smsMarkerConfig(settings),pattern=compileSmsTemplate(cfg.template),out=[];
 const found=blocks(spacing(clean(raw)),decode(cfg.start),decode(cfg.end));
 if(diagnostic)diagnostic.blocks+=found.length;
 for(const block of found){
  const body=plain(block.text).trim(),matches=[...body.matchAll(pattern)];
  for(let i=0;i<matches.length;i++){
   const m=matches[i],value=body.slice(m.index+m[0].length,matches[i+1]?.index??body.length).trim();
   if(!value)continue;
   const photo=value.match(/\[(?:Фото(?:графия)?|Photo|Image)\s*:\s*([^\]]+)\]/iu);
   const name=m.groups.name.trim(),to=m.groups.to?.trim()||'',time=m.groups.time.replace(/\s/g,'').padStart(5,'0');
   if(!name||!/\p{L}/u.test(name))continue;
   out.push({name,to,time,date:parseSmsDate(m.groups.date),text:(photo?value.replace(photo[0],''):value).trim().slice(0,2000),photoDesc:photo?photo[1].trim():'',offset:block.offset+m.index});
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
 return saved&&Array.isArray(saved.rows)&&saved.source===sourceKey(message,external)?saved:null;
}
export function buildMarkedSmsSnapshot(message,settings,external=true){
 const cfg=smsMarkerConfig(settings),source=sourceKey(message,external),config=JSON.stringify(cfg),old=message?.extra?.glassphoneMarkedSms;
 if(old?.source===source&&old?.config===config&&old?.revision===PARSER_REVISION)return old;
 const rows=[],counts=new Map(),oldRows=new Map((old?.rows||[]).map(r=>[r.id,r])),diagnostic={blocks:0};
 for(const [s,raw] of sources(message,external).entries()){
  const local=new Map(),legacyCounts=new Map();
  for(const row of parseMarkedSms(raw,cfg,diagnostic)){
   const content=JSON.stringify([row.name.toLowerCase(),row.to.toLowerCase(),row.time,row.date?.label||'',row.text,row.photoDesc]),n=(local.get(content)||0)+1;local.set(content,n);
   if(n<=(counts.get(content)||0))continue;
   const legacyContent=JSON.stringify([row.name.toLowerCase(),row.to.toLowerCase(),row.time,row.date?.label||'',row.text,row.photoDesc.slice(0,1000)]);
   const legacyN=(legacyCounts.get(legacyContent)||0)+1;legacyCounts.set(legacyContent,legacyN);
   const fullId=signature(content)+':'+n,legacyId=signature(legacyContent)+':'+legacyN;
   const prev=oldRows.get(fullId)||oldRows.get(legacyId),id=prev?.id||fullId;
   rows.push({...row,id,offset:prev?.offset??(row.offset+s*1000000),...(prev?.img?{img:prev.img}:{}),...(prev?.photoEdit?{photoEdit:prev.photoEdit}:{}),...(typeof prev?.useLatestOutfit==='boolean'?{useLatestOutfit:prev.useLatestOutfit}:{}),...(['description','rp','merge'].includes(prev?.wardrobeMode)?{wardrobeMode:prev.wardrobeMode}:{})});
  }
  for(const [k,n] of local)counts.set(k,Math.max(n,counts.get(k)||0));
 }
 // A format switch must not erase already imported messages from an unchanged post.
 const matched=rows.length;
 if(old?.source===source){const ids=new Set(rows.map(r=>r.id));for(const row of old.rows||[])if(!ids.has(row.id))rows.push(row);}
 return {source,config,revision:PARSER_REVISION,rows,diagnostic:{...diagnostic,matched}};
}
export function recentSmsPosts(chat,excluded=()=>false,limit=2,countAll=true){
 const picked=[];let count=0;limit=Math.min(50,Math.max(1,Number(limit)||2));
 for(let i=chat.length-1;i>=0;i--){const m=chat[i];if(!m?.mes||m.is_system||excluded(m))continue;count++;if(picked.length<limit)picked.push({message:m,index:i});if(!countAll&&picked.length>=limit)break;}
 return {count,picked:picked.reverse()};
}

/** Merge source mirrors and explicit phone tags one-to-one after contact identity reconciliation. */
export function mergeMarkedSmsEntries(entries,normalize){
 const marked=entries.filter(e=>e.rpMarked);if(!marked.length)return entries;
 const other=entries.filter(e=>!e.rpMarked),used=new Set(),byPost=new Map(),markedByPost=new Map();
 const group=(map,e)=>{if(!map.has(e.idx))map.set(e.idx,[]);map.get(e.idx).push(e);};
 for(const row of other)group(byPost,row);for(const row of marked)group(markedByPost,row);
 const value=v=>normalize(v)||String(v||'').trim();
 const same=(a,b)=>{
   if(a.idx!==b.idx||a.dir!==b.dir||!!a.voice!==!!b.voice||b.shot)return false;
   const at=value(a.text),bt=value(b.text),ap=value(a.photoDesc),bp=value(b.photoDesc);
   if(ap&&bp)return ap===bp&&(!at||!bt||at===bt);
   if(ap&&bt===value('[Фото: '+a.photoDesc+']'))return true;
   if(ap&&bt===value('[Photo: '+a.photoDesc+']'))return true;
   return !!at&&at===bt;
 };
 const merged=marked.map(m=>{
   const candidates=byPost.get(m.idx)||[];
   const match=candidates.find(x=>!used.has(x)&&!x.rpInferred&&same(m,x))||candidates.find(x=>!used.has(x)&&same(m,x));
   if(!match)return m;
   used.add(match);
   return {...match,...m,photoDesc:m.photoDesc||match.photoDesc,photoGenDesc:m.photoGenDesc||match.photoGenDesc,img:m.img||match.img,useLatestOutfit:m.useLatestOutfit??match.useLatestOutfit,wardrobeMode:m.wardrobeMode??match.wardrobeMode,
     reactions:m.reactions?.length?m.reactions:match.reactions,botReactions:match.botReactions};
 });
 // A prose heuristic and a tel tag may both mirror the same marked message.
 for(const x of other)if(x.rpInferred&&(markedByPost.get(x.idx)||[]).some(m=>same(m,x)))used.add(x);
 return [...other.filter(x=>!used.has(x)),...merged.filter(x=>!x.rpMarkerHidden)];
}
