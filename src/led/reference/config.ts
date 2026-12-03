import { SCENE_IDS, isRatio, readLed } from '../types';
import { lunarText } from '../../lib/lunar';
import { isReferenceScene } from './registry';
import type { LedConfigV2 } from './types';
const object = (x:unknown):Record<string,unknown> => x && typeof x === 'object' ? x as Record<string,unknown> : {};
const str = (x:unknown,d='') => typeof x === 'string' ? x : d;
const num = (x:unknown,d:number) => typeof x === 'number' && Number.isFinite(x) ? x : d;
const bool = (x:unknown,d:boolean) => typeof x === 'boolean' ? x : d;
export function migrateLedConfig(raw:unknown):LedConfigV2 {
 const r=object(raw), t=object(r.text), f=object(r.fonts), fx=object(r.fx), m=object(r.monogram), a=object(r.audio), o=object(r.offset), family=object(r.family);
 const oldMonogram = str(r.monogram); const scene=str(r.scene);
 const audioSource = str(a.source); const sources=['none','wedding','asset','upload','synth'];
 return {schemaVersion:2,scene: isReferenceScene(scene) || (SCENE_IDS as string[]).includes(scene) ? scene as LedConfigV2['scene'] : 'sao-roi',ratio:isRatio(r.ratio)?r.ratio:'16:9',
 text:{a:str(t.a,str(r.name1)),b:str(t.b,str(r.name2)),title:str(t.title,str(r.title)),amp:str(t.amp,'&'),date:str(t.date,str(r.dateText)),lunar:str(t.lunar),message:str(t.message,str(r.message))},
 family:{groom:Array.isArray(family.groom)?family.groom.filter((v):v is string=>typeof v==='string'):[],bride:Array.isArray(family.bride)?family.bride.filter((v):v is string=>typeof v==='string'):[]},
 fonts:{names:str(f.names,str(r.font,'great-vibes')),title:str(f.title,'serif'),date:str(f.date,'serif'),message:str(f.message,'serif')},tone:str(r.tone,str(r.accent)),scale:num(r.scale,num(r.textScale,1)),offset:{x:num(o.x,0),y:num(o.y,0)},mode:r.mode==='cycle'?'cycle':'all',
 fx:{density:num(fx.density,num(r.density,1)),speed:num(fx.speed,num(r.speed,1)),rain:num(fx.rain,num(r.rain,1)),wave:num(fx.wave,num(r.wave,1)),spot:num(fx.spot,num(r.spot,1))},seed:num(r.seed,1),playing:bool(r.playing,true),
 monogram:{enabled:bool(m.enabled,bool(r.showMonogram,true)),mode:m.mode==='custom'||oldMonogram?'custom':'auto',text:str(m.text,oldMonogram)},
 audio:{enabled:bool(a.enabled,false),source:(sources.includes(audioSource)?audioSource:'none') as LedConfigV2['audio']['source'],src:str(a.src),title:str(a.title),...(typeof a.trackId==='string'?{trackId:a.trackId}:{}),volume:Math.max(0,Math.min(1,num(a.volume,.85)))}};
}

/** Resolve tên và ngày từ thiệp nếu cấu hình LED cũ để trống. */
export function readLedV2(w:import('../../lib/types').WeddingData):LedConfigV2 {
 const c=migrateLedConfig(w.led); const legacy=readLed(w);
 if ((w.led as Record<string,unknown> | undefined)?.schemaVersion !== 2) { c.text.title=legacy.title;c.text.message=legacy.message;c.text.lunar=legacy.showLunar && w.mainDate ? lunarText(w.mainDate) : ''; }
 const first=w.brideFirst?w.bride?.name:w.groom?.name; const second=w.brideFirst?w.groom?.name:w.bride?.name;
 c.text.a ||= first || 'Chú rể'; c.text.b ||= second || 'Cô dâu';
 if (!c.text.date && w.mainDate) { const parts=w.mainDate.slice(0,10).split('-'); c.text.date=parts.length===3?`${parts[2]}.${parts[1]}.${parts[0]}`:w.mainDate; }
 return c;
}
