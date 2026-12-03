import { SourceDynamicRenderer, sourceEffects, sourceTransitionDurations } from './source-dynamic.generated';
import type { SlideSceneV2 } from '../schema';

/** The project retains the approved sum-of-durations timeline. */
export function sourceDynamicTimeline(scenes: Pick<SlideSceneV2,'duration'|'transition'>[]) {
 let total=0;const starts:number[]=[], durs:number[]=[], tr:number[]=[];
 scenes.forEach((scene,i)=>{starts.push(total);durs.push(scene.duration);tr.push(i && scene.transition.id!=='cut'?Math.min((sourceTransitionDurations as Record<string,number>)[scene.transition.id] ?? 1.28,scene.duration*.45,scenes[i-1].duration*.45):0);total+=scene.duration;});
 return {starts,durs,tr,total,count:scenes.length,trans:scenes.map(s=>s.transition.id),transParams:scenes.map(s=>s.transition.params)};
}

type Raster = {image:CanvasImageSource & {width:number;height:number};kind:'photo'|'card'};
export class SourceDynamicSurface {
 private canvas:HTMLCanvasElement;
 private renderer:any;
 constructor(width:number,height:number) {
  this.canvas=document.createElement('canvas');
  this.renderer=new SourceDynamicRenderer(this.canvas,width,height);
  // Frames are synchronously supplied by the caller; do not start source URL loaders.
  this.renderer.keepNear=()=>{};
 }
 draw(ctx:CanvasRenderingContext2D,scenes:SlideSceneV2[],timeMs:number,rasters:Map<number,Raster>,effectId:string,video:HTMLVideoElement|null,dim=1) {
  this.render(ctx,scenes,timeMs,rasters,effectId,video,dim);
  // Mỗi khung độc lập với khung trước: xoá rồi mới chép kết quả WebGL.
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.drawImage(this.canvas,0,0);
  ctx.restore();
 }
 private render(ctx:CanvasRenderingContext2D,scenes:SlideSceneV2[],timeMs:number,rasters:Map<number,Raster>,effectId:string,video:HTMLVideoElement|null,dim:number) {
  const r=this.renderer, gl:WebGL2RenderingContext=r.gl;
  r.resize(ctx.canvas.width,ctx.canvas.height);
  const timeline=sourceDynamicTimeline(scenes);
  r.sources=scenes.map(s=>({kind:s.layoutId==='single'?'photo':'card'}));
  for(const [i,entry] of rasters){
   r.sources[i].kind=entry.kind;
   let texture=r.textures.get(i);
   if(!texture){const tex=gl.createTexture();if(!tex)throw Error('Không tạo được texture trình chiếu');texture={tex,w:0,h:0};r.textures.set(i,texture);}
   const img=entry.image; const width=(img as HTMLImageElement).naturalWidth || img.width, height=(img as HTMLImageElement).naturalHeight || img.height;
   gl.bindTexture(gl.TEXTURE_2D,texture.tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img as TexImageSource);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);texture.w=width;texture.h=height;
  }
  if(video && video.readyState>=2)r.setBackground(video,video.videoWidth,video.videoHeight,dim);else r.setBackground(null);
  const effect=sourceEffects.find((e:{id:string})=>e.id===effectId) || sourceEffects[0];
  r.draw(Math.min(Math.max(0,timeMs/1000),timeline.total),{...timeline,motion:scenes.map(s=>s.motion==='auto'?null:s.motion)},effect);
 }
 dispose(){this.renderer.dispose();}
}
