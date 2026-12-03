// Each chat owns its own request status; no polling of chat history or full UI redraw.
const states=new WeakMap(),listeners=new Set();
function state(owner){if(!states.has(owner))states.set(owner,{active:new Map(),error:null});return states.get(owner);}
function emit(){for(const fn of listeners)try{fn();}catch(e){console.warn('[GlassPhone] generation status',e);}}
export function subscribeGeneration(fn){listeners.add(fn);return()=>listeners.delete(fn);}
export function beginGeneration(owner,label){
 const s=state(owner),id=Symbol(label);s.error=null;s.active.set(id,{label,started:Date.now(),phase:'prepare'});emit();return id;
}
export function generationPhase(owner,id,phase){const r=state(owner).active.get(id);if(r){r.phase=phase;emit();}}
export function endGeneration(owner,id,error=null){
 const s=state(owner),r=s.active.get(id);if(!r)return;
 s.active.delete(id);
 if(error&&error.name!=='AbortError')s.error={label:r.label,message:String(error.message||error).slice(0,500)};
 emit();
}
export function generationSnapshot(owner){const s=state(owner);return {active:[...s.active.values()],error:s.error};}
export function clearGenerationError(owner){state(owner).error=null;emit();}
