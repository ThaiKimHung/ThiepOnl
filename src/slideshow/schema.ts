import { LAYOUT_CATALOG } from './catalog.generated';
import { readSS as readLegacySS } from './types';

export interface PhotoSlot { id: string; src: string; focal: { x: number; y: number }; zoom: number; rotation: number }
export interface TextLayer { id: string; key: string; text: string; x: number; y: number; width: number; height: number; fontId: string; fontSize: number; color: string; align: 'left' | 'center' | 'right'; rotation: number; opacity: number }
export interface StickerLayer { id: string; assetId: string; x: number; y: number; width: number; height: number; rotation: number; opacity: number }
export interface SlideSceneV2 { id: string; layoutId: string; photos: PhotoSlot[]; textLayers: TextLayer[]; stickers: StickerLayer[]; duration: number; transition: { id: string; params: Record<string, unknown> }; motion: string; hidden: boolean }
export interface SlideshowConfigV2 { schemaVersion: 2; presetId: string; effectPackId: string; backgroundId: string | null; scenes: SlideSceneV2[]; music: {src: string; title: string; volume:number}; aspect: '16:9' | '9:16' | '1:1'; resolution: '720p' | '1080p' | '2k' | '4k'; seed: number; uploads: string[]; legacy?: Record<string, unknown> }
const aliases: Record<string,string> = {full:'single','single-frame':'framed','polaroid-3':'polaroid3',pair:'duo',text:'textcard'};
const str = (x: unknown, d = '') => typeof x === 'string' ? x : d;
const num = (x: unknown, d: number) => typeof x === 'number' && Number.isFinite(x) ? x : d;
const obj = (x: unknown): Record<string, any> => x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, any> : {};
const layer = (key: string, text: string, i: number): TextLayer => ({ id:`text-${i}-${key}`, key, text, x:.1, y:.35+i*.1, width:.8, height:.1, fontId:'cormorant', fontSize:60, color:'#2d2630', align:'center', rotation:0, opacity:1 });
export function migrateSlideshow(value: unknown): SlideshowConfigV2 {
 const raw = obj(value); const scenes = Array.isArray(raw.scenes) ? raw.scenes : [];
 return { schemaVersion:2, presetId:str(raw.presetId,str(raw.preset,'album')), effectPackId:str(raw.effectPackId,'khong'), backgroundId:typeof raw.backgroundId === 'string' ? raw.backgroundId : null,
 scenes:scenes.map((input: unknown, index: number) => { const s=obj(input), texts=obj(s.text); const photos=Array.isArray(s.photos)?s.photos:[]; const id=str(s.id,`scene-${index}`);
 return { id, layoutId: aliases[str(s.layoutId,str(s.layout,'single'))] || str(s.layoutId,str(s.layout,'single')),
 photos:photos.map((p: unknown,i: number) => {const v=obj(p), f=obj(v.focal); return {id:str(v.id,`${id}-photo-${i}`),src:typeof p === 'string'?p:str(v.src),focal:{x:num(f.x,.5),y:num(f.y,.5)},zoom:num(v.zoom,1),rotation:num(v.rotation,0)};}),
 textLayers:Array.isArray(s.textLayers) ? s.textLayers.map((t: unknown,i: number) => { const v=obj(t); return {...layer(str(v.key,`custom-${i}`),str(v.text),i),id:`${id}-text-${i}`,...v}; }) : Object.entries(texts).filter(([,v])=>typeof v === 'string').map(([k,v],i)=>({...layer(k,v as string,i),id:`${id}-text-${i}`})),
 stickers:Array.isArray(s.stickers)?s.stickers:[], duration:Math.max(.5,num(s.duration,5)), transition:typeof s.transition === 'string'?{id:s.transition,params:{}}:{id:str(obj(s.transition).id,'fade'),params:obj(obj(s.transition).params)},motion:str(s.motion,'auto'),hidden:s.hidden === true } as SlideSceneV2; }),
 music:{src:str(obj(raw.music).src),title:str(obj(raw.music).title),volume:Math.max(0,Math.min(1,num(obj(raw.music).volume,1)))}, aspect:['16:9','9:16','1:1'].includes(raw.aspect)?raw.aspect:'16:9',resolution:['720p','1080p','2k','4k'].includes(raw.resolution)?raw.resolution:'1080p',seed:num(raw.seed,1),uploads:Array.isArray(raw.uploads)?raw.uploads.filter((x: unknown)=>typeof x === 'string'):[],legacy:raw.schemaVersion===2 ? raw.legacy : raw };
}
export function setSceneLayout(scene: SlideSceneV2, layoutId: string): SlideSceneV2 {
 const meta=LAYOUT_CATALOG.find(l=>l.id===layoutId); if(!meta) return scene;
 const existing=new Set(scene.textLayers.map(l=>l.key));
 const added=meta.texts.filter(t=>!existing.has(t.key)).map((t,i)=>({...layer(t.key,'',scene.textLayers.length+i),id:`${scene.id}-text-${scene.textLayers.length+i}`}));
 const photos=[...scene.photos]; while(photos.length<meta.photos) photos.push({id:`${scene.id}-photo-${photos.length}`,src:'',focal:{x:.5,y:.5},zoom:1,rotation:0}); return {...scene,layoutId,photos,textLayers:[...scene.textLayers,...added]};
}
export function slideshowTimeline(config: SlideshowConfigV2) { let start=0; return config.scenes.filter(s=>!s.hidden).map(s=>{const duration=Math.max(0,s.duration*1000), span={id:s.id,start,duration}; start+=duration; return span;}); }

/** Compatibility projection for the existing editor; V2-only fields remain in the source graph. */
export function toLegacyConfig(v2: SlideshowConfigV2): import('./types').SlideshowConfig {
 const reverse:Record<string,string>={single:'full',framed:'single-frame',duo:'pair',polaroid3:'polaroid-3',textcard:'text'};
 const base=(v2.legacy || {}) as Partial<import('./types').SlideshowConfig>;
 return {preset:(v2.presetId as import('./types').PresetId)||'album',scenes:v2.scenes.map(s=>({id:s.id,layout:(reverse[s.layoutId] || s.layoutId) as import('./types').LayoutId,photos:s.photos.map(p=>p.src),text:Object.fromEntries(s.textLayers.map(l=>[l.key,l.text])),duration:s.duration,transition:s.transition.id as import('./types').TransitionId,motion:s.motion as import('./types').MotionId})),music:v2.music,resolution:v2.resolution,aspect:v2.aspect,bg:base.bg || '#FBF3EE',accent:base.accent || '#B4566A',overlays:base.overlays || [],uploads:v2.uploads};
}
export function mergeLegacyConfig(previous: SlideshowConfigV2, legacy: import('./types').SlideshowConfig): SlideshowConfigV2 {
 const migrated=migrateSlideshow(legacy);
 return {...previous,presetId:migrated.presetId,music:migrated.music,aspect:migrated.aspect,resolution:migrated.resolution,uploads:migrated.uploads,legacy:{...previous.legacy,...legacy},scenes:migrated.scenes.map(s=>{let old=previous.scenes.find(x=>x.id===s.id);if(!old){ const source=previous.scenes.find(x=>x.layoutId===s.layoutId && x.duration===s.duration && JSON.stringify(x.photos.map(p=>p.src))===JSON.stringify(s.photos.map(p=>p.src)) && s.textLayers.every(t=>x.textLayers.some(l=>l.key===t.key && l.text===t.text))); if(!source)return s;old={...source,id:s.id,photos:source.photos.map((p,i)=>({...p,id:`${s.id}-photo-${i}`})),textLayers:source.textLayers.map((l,i)=>({...l,id:`${s.id}-text-${i}`})),stickers:source.stickers.map((l,i)=>({...l,id:`${s.id}-sticker-${i}`}))};}return {...old,layoutId:s.layoutId,duration:s.duration,motion:s.motion,transition:s.transition,photos:s.photos.map((p,i)=>({...p,...old.photos[i],src:p.src})),textLayers:[...old.textLayers.map(l=>({...l,text:s.textLayers.find(t=>t.key===l.key)?.text ?? l.text})),...s.textLayers.filter(l=>!old.textLayers.some(o=>o.key===l.key))]};})};
}

/** Reads stored V2 or migrates the legacy/default slideshow without discarding fields. */
export function readSS(wedding: import('../lib/types').WeddingData): SlideshowConfigV2 {
 const raw= wedding.slideshow as Record<string, unknown> | undefined; return migrateSlideshow(raw && Array.isArray(raw.scenes) && raw.scenes.length ? raw : readLegacySS(wedding));
}
