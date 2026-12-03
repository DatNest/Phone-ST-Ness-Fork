export function luminance(rgb){
 return rgb.slice(0,3).map(v=>{v=Math.max(0,Math.min(255,v))/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
}
export function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v*(1-t)+b[i]*t));
export function settingsPalette(background){
 const bg=background.slice(0,3),black=[0,0,0],white=[255,255,255];
 const ink=contrast(bg,black)>=contrast(bg,white)?black:white;
 // Every text surface uses a tested foreground. If the background is a
 // middle grey, prefer the original background over a low-contrast tint.
 const safeSurface=(t)=>{const a=mix(bg,ink,t);return contrast(a,ink)>=4.5?a:bg;};
 const surface=safeSurface(.045),field=safeSurface(.085);
 let muted=ink;for(const t of [.22,.16,.1,.05]){const a=mix(ink,bg,t);if([bg,surface,field].every(s=>contrast(s,a)>=4.5)){muted=a;break;}}
 return {bg,ink,surface,field,muted,line:mix(bg,ink,.24),onInk:ink===black?white:black,light:ink===black};
}
export function applySettingsPalette(node){
 if(!node)return;const phone=document.getElementById('gp-phone');if(!phone)return;
 const probe=document.createElement('span');probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;background-color:var(--gp-home-sheet-bg,#26232a);';
 phone.append(probe);const value=getComputedStyle(probe).backgroundColor;probe.remove();
 let rgb=[38,35,42];try{const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});ctx.fillStyle='#26232a';ctx.fillStyle=value;ctx.fillRect(0,0,1,1);const p=ctx.getImageData(0,0,1,1).data;if(p[3])rgb=[p[0],p[1],p[2]];}catch{}
 const p=settingsPalette(rgb),names={bg:'bg',ink:'fg',surface:'surface',field:'field',muted:'muted',line:'border',onInk:'on-ink'};
 for(const [k,v] of Object.entries(names))node.style.setProperty('--gp-settings-'+v,'rgb('+p[k].join(',')+')');
 node.style.setProperty('--gp-settings-scheme',p.light?'light':'dark');
 if(node!==phone)node.style.colorScheme=p.light?'light':'dark';
}
