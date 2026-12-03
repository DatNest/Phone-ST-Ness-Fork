import {smsMarkerConfig} from './rp-sms-markers.js';
// The existing extension-wide marker fields remain the single shared source.
// Only opt-out chats keep a separate snapshot in chat metadata.
export const CLOCK_MARKER_KEYS=['storyClockTimeStart','storyClockTimeEnd','storyClockDateStart','storyClockDateEnd'];
const defaults=['time=','|','date=','|'];
export function markerProfile(value={}){
 const obj=value&&typeof value==='object'?value:{};
 return {...Object.fromEntries(CLOCK_MARKER_KEYS.map((key,i)=>[key,typeof obj[key]==='string'?obj[key].slice(0,512):defaults[i]])),rpSmsMarkers:smsMarkerConfig(obj.rpSmsMarkers)};
}
export function usesSharedMarkers(meta){return meta?.rpMarkerScope!=='local';}
export function effectiveMarkerProfile(global,meta){
 return markerProfile(!usesSharedMarkers(meta)&&meta?.rpLocalMarkers?meta.rpLocalMarkers:global);
}
export function changeMarkerScope(global,meta,shared){
 if(usesSharedMarkers(meta)===shared)return false;
 if(!shared&&!meta.rpLocalMarkers)meta.rpLocalMarkers=markerProfile(global);
 meta.rpMarkerScope=shared?'shared':'local';
 return true;
}
export function writeMarkerProfile(global,meta,patch){
 const updated=markerProfile({...effectiveMarkerProfile(global,meta),...patch});
 if(usesSharedMarkers(meta)){Object.assign(global,updated);return 'shared';}
 meta.rpLocalMarkers=updated;return 'local';
}
