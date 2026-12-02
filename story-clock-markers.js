// Literal delimiters, not executable regular expressions. Only the two latest
// genuine RP posts are inspected; no request, device clock, or old AI cache.
const marker = v => typeof v === 'string' ? v.slice(0,512).replace(/\\n/g,'\n').replace(/\\t/g,'\t') : '';
export function localClockConfig(settings={}) {
    return {timeStart:marker(settings.storyClockTimeStart),timeEnd:marker(settings.storyClockTimeEnd),dateStart:marker(settings.storyClockDateStart),dateEnd:marker(settings.storyClockDateEnd)};
}
function blocks(text,start,end) {
    if(!start||!end||start===end)return [];
    const result=[];let cursor=0;
    for(;;){
        const a=text.indexOf(start,cursor);if(a<0)break;
        const from=a+start.length,b=text.indexOf(end,from),next=text.indexOf(start,from);
        if(b<0)break;
        if(next>=0&&next<b){cursor=next;continue;}
        result.push(text.slice(from,b));cursor=b+end.length;
    }
    return result.reverse();
}
function parseTime(value) {
    const s=String(value).trim();
    // Only numeric 24-hour clock values; labels such as "late night" are ignored.
    const m=/(?<![\p{L}\d:])([01]?\d|2[0-3])\s*:\s*([0-5]\d)(?::[0-5]\d)?(?![\d:])/u.exec(s);
    if(m)return {hours:Number(m[1]),minutes:Number(m[2])};
    // An isolated hour is allowed, but do not interpret a date or arbitrary number as a clock.
    const hour=/^([01]?\d|2[0-3])\s*(?:$|[|,;—–]\s*[^\d]*$)/u.exec(s);
    return hour?{hours:Number(hour[1]),minutes:0}:null;
}
const months=['январ','феврал','март','апрел','мая','июн','июл','август','сентябр','октябр','ноябр','декабр'];
function validDate(year,month,day) {
    if(year!==null&&(!Number.isInteger(year)||year<1||year>9999))return null;
    const d=new Date(0);d.setUTCFullYear(year??2000,month-1,day);
    if(d.getUTCFullYear()!==(year??2000)||d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return null;
    const pad=n=>String(n).padStart(2,'0');
    return {...(year===null?{}:{year}),month,day,label:pad(day)+'.'+pad(month)};
}
function parseDate(value){
    const s=String(value);
    const iso=/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/u.exec(s);
    if(iso)return validDate(+iso[1],+iso[2],+iso[3]);
    const dmy=/(?<![\d./])(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?(?![\d./])/u.exec(s);
    if(dmy)return validDate(dmy[3]?+dmy[3]:null,+dmy[2],+dmy[1]);
    const words=/(?<!\d)(\d{1,2})\s+([а-яё]+)(?:\s+(\d{4})(?!\d))?/iu.exec(s);
    if(words){const month=months.findIndex(stem=>words[2].toLowerCase().startsWith(stem))+1;return month?validDate(words[3]?+words[3]:null,month,+words[1]):null;}
    return null;
}
const clean=s=>String(s??'').replace(/<(think|thinking|reasoning|analysis|reflection)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'');
function parts(message) {
    const main=clean(message.mes),ex=message.extra||{},result=[main];
    const raw=ex.ht_raw,core=s=>clean(s).replace(/<!--[\s\S]*?-->/g,'').replace(/\s+/g,' ').trim();
    if(typeof raw?.raw==='string'&&(raw.swipe==null||raw.swipe===(message.swipe_id??0))&&core(raw.raw)===core(main))result.push(clean(raw.raw));
    for(const key of ['extblocks','display_text'])if(typeof ex[key]==='string')result.push(clean(ex[key]));
    return [...new Set(result)].filter(Boolean);
}
const cache=new WeakMap();
export function readLocalStoryClock(chat,settings,excluded=()=>false) {
    if(!Array.isArray(chat))return null;
    const c=localClockConfig(settings);
    const picked=[];
    for(let i=chat.length-1;i>=0&&picked.length<2;i--){
        const m=chat[i];if(!m?.mes||m.is_system||excluded(m)||!clean(m.mes).trim())continue;
        picked.push(m);
    }
    // Compare exact raw strings and metadata, not just message count: swipes and edits invalidate.
    const keys=picked.map(m=>[m,m.mes,m.swipe_id,m.extra?.ht_raw?.raw,m.extra?.ht_raw?.swipe,m.extra?.extblocks,m.extra?.display_text]);
    const signature=JSON.stringify(c),old=cache.get(chat);
    if(old?.signature===signature&&old.keys.length===keys.length&&keys.every((row,i)=>row.every((v,j)=>v===old.keys[i][j])))return old.value;
    let date=null,time=null;
    for(const message of picked){
        for(const text of parts(message)){
            if(!time)for(const b of blocks(text,c.timeStart,c.timeEnd)){time=parseTime(b);if(time)break;}
            if(!date)for(const b of blocks(text,c.dateStart,c.dateEnd)){date=parseDate(b);if(date)break;}
            if(time&&date)break;
        }
        if(time&&date)break;
    }
    const value=date||time?Object.freeze({...date,...time,...(!date?{timeOnly:true}:{}),source:'rp-markers'}):null;
    cache.set(chat,{signature,keys,value});
    return value;
}
