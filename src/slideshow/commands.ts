import { setSceneLayout, type SlideSceneV2, type SlideshowConfigV2, type TextLayer } from './schema';
export type SlideCommand =
 | {type:'set-layout';sceneId:string;layoutId:string}
 | {type:'swap-photo';sceneId:string;from:number;to:number}
 | {type:'reorder-scene';from:number;to:number}
 | {type:'duplicate-scene';sceneId:string}
 | {type:'hide-scene';sceneId:string;hidden:boolean}
 | {type:'remove-scene';sceneId:string}
 | {type:'add-scene';scene:SlideSceneV2}
 | {type:'update-layer';sceneId:string;layerId:string;changes:Partial<TextLayer>};
function unique(base:string, used:Set<string>) {let id=base, i=1;while(used.has(id)) id=`${base}-${i++}`;used.add(id);return id;}
export function applySlideCommand(config:SlideshowConfigV2, command:SlideCommand):SlideshowConfigV2 {
 const scenes=[...config.scenes];
 if(command.type==='reorder-scene') {if(command.from<0||command.from>=scenes.length||command.to<0||command.to>=scenes.length)return config;const [scene]=scenes.splice(command.from,1);scenes.splice(command.to,0,scene);}
 else if(command.type==='add-scene') scenes.push(command.scene);
 else if(command.type==='remove-scene') return {...config,scenes:scenes.filter(s=>s.id!==command.sceneId)};
 else {const i=scenes.findIndex(s=>s.id===command.sceneId);if(i<0)return config;const scene=scenes[i];
 if(command.type==='set-layout') scenes[i]=setSceneLayout(scene,command.layoutId);
 if(command.type==='hide-scene') scenes[i]={...scene,hidden:command.hidden};
 if(command.type==='swap-photo') {const photos=[...scene.photos];if(!photos[command.from]||!photos[command.to])return config;[photos[command.from],photos[command.to]]=[photos[command.to],photos[command.from]];scenes[i]={...scene,photos};}
 if(command.type==='update-layer') scenes[i]={...scene,textLayers:scene.textLayers.map(l=>l.id===command.layerId?{...l,...command.changes,id:l.id}:l)};
 if(command.type==='duplicate-scene') {const ids=new Set(scenes.flatMap(s=>[s.id,...s.photos.map(p=>p.id),...s.textLayers.map(l=>l.id),...s.stickers.map(l=>l.id)]));const clone={...scene,id:unique(scene.id,ids),photos:scene.photos.map(p=>({...p,id:unique(p.id,ids),focal:{...p.focal}})),textLayers:scene.textLayers.map(l=>({...l,id:unique(l.id,ids)})),stickers:scene.stickers.map(l=>({...l,id:unique(l.id,ids)}))};scenes.splice(i+1,0,clone);}
 }
 return {...config,scenes};
}
