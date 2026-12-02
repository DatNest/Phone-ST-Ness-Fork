
function unpackPhoneZip(b64){
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',map=Object.fromEntries([...abc].map((c,i)=>[c,i]));
 let bytes=[],acc=0,bits=0;for(const c of b64){if(!(c in map))continue;acc=(acc<<6)|map[c];bits+=6;if(bits>=8){bits-=8;bytes.push((acc>>>bits)&255);}}
 const z=Uint8Array.from(bytes),u16=(a,p)=>a[p]|a[p+1]<<8,u32=(a,p)=>(a[p]|a[p+1]<<8|a[p+2]<<16|a[p+3]<<24)>>>0;
 const utf=a=>decodeURIComponent(Array.from(a,b=>'%'+b.toString(16).padStart(2,'0')).join(''));
 function encode(a){let s='';for(let i=0;i<a.length;i+=3){let x=(a[i]<<16)|((a[i+1]||0)<<8)|(a[i+2]||0);s+=abc[(x>>18)&63]+abc[(x>>12)&63]+(i+1<a.length?abc[(x>>6)&63]:'=')+(i+2<a.length?abc[x&63]:'=');}return s;}
 function inflate(a,size){
  let p=0,buf=0,nb=0;const out=new Uint8Array(size);let o=0;
  function read(n){while(nb<n){if(p>=a.length)throw Error('truncated deflate');buf|=a[p++]<<nb;nb+=8;}let v=buf&((1<<n)-1);buf>>>=n;nb-=n;return v;}
  function huff(lens){let count=Array(16).fill(0),next=Array(16).fill(0),tables=Array.from({length:16},()=>new Map());for(const l of lens)if(l)count[l]++;let c=0;for(let i=1;i<=15;i++){c=(c+count[i-1])<<1;next[i]=c;}lens.forEach((l,i)=>{if(l)tables[l].set(next[l]++,i);});return tables;}
  function sym(t){let c=0;for(let i=1;i<=15;i++){c=c*2+read(1);if(t[i].has(c))return t[i].get(c);}throw Error('invalid huffman');}
  const lb=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],le=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],db=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],de=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];let last;
  do{last=read(1);let type=read(2),lit,dist;if(type===0){read(nb%8);let len=read(16);if((len^read(16))!==65535)throw Error('bad len');while(len--)out[o++]=read(8);continue;}
   if(type===1){lit=huff(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8));dist=huff(Array(32).fill(5));}
   else if(type===2){let nl=read(5)+257,nd=read(5)+1,nc=read(4)+4,order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],ls=Array(19).fill(0);for(let i=0;i<nc;i++)ls[order[i]]=read(3);let ct=huff(ls),all=[];while(all.length<nl+nd){let n=sym(ct);if(n<16)all.push(n);else{let len=n===16?read(2)+3:n===17?read(3)+3:read(7)+11;let x=n===16?all.at(-1):0;while(len--)all.push(x);}}lit=huff(all.slice(0,nl));dist=huff(all.slice(nl));}
   else throw Error('bad block');
   for(;;){let x=sym(lit);if(x<256)out[o++]=x;else if(x===256)break;else{let i=x-257,len=lb[i]+read(le[i]),j=sym(dist),d=db[j]+read(de[j]);if(!Number.isFinite(len+d)||d>o)throw Error('invalid distance');while(len--){out[o]=out[o-d];o++;}}if(o>size)throw Error('overflow');}
  }while(!last);if(o!==size)throw Error('bad size '+o+' != '+size);return out;
 }
 function crc(a){let c=0xffffffff;for(let b of a){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
 let end=z.length-22;while(end>=0&&u32(z,end)!==0x06054b50)end--;if(end<0)throw Error('no central dir');
 let p=u32(z,end+16),count=u16(z,end+10),files={};
 for(let i=0;i<count;i++){if(u32(z,p)!==0x02014b50)throw Error('bad directory');let method=u16(z,p+10),checksum=u32(z,p+16),cs=u32(z,p+20),size=u32(z,p+24),nl=u16(z,p+28),xl=u16(z,p+30),cl=u16(z,p+32),off=u32(z,p+42),name=utf(z.slice(p+46,p+46+nl));p+=46+nl+xl+cl;
  if(name.endsWith('/'))continue;if(!name.startsWith('Phone-ST-main/')||name.includes('..')||size>3000000)throw Error('unsafe member '+name);
  let start=off+30+u16(z,off+26)+u16(z,off+28),raw=z.slice(start,start+cs),data=method===0?raw:method===8?inflate(raw,size):null;if(!data||data.length!==size||crc(data)!==checksum)throw Error('bad CRC '+name);
  files[name.slice('Phone-ST-main/'.length)]={data,text:()=>utf(data),base64:()=>encode(data)};
 }return files;
}

export { unpackPhoneZip };
