import { createEffect as scene1 } from './effects/scene1';
import { createEffect as scene2 } from './effects/scene2';
import { createEffect as scene3 } from './effects/scene3';
import { referenceScenes } from './registry';
import type { FrameRenderer, LedConfigV2 } from './types';

/** Vẽ nền tại thời gian xác định; các giá trị điều khiển thay đổi trực tiếp khung hình. */
export function drawReferenceBackground(ctx:CanvasRenderingContext2D, video:HTMLVideoElement, tMs:number, config:LedConfigV2) {
 const w=ctx.canvas.width,h=ctx.canvas.height; if(!video.videoWidth)return;
 const factor=Math.max(w/video.videoWidth,h/video.videoHeight), dw=video.videoWidth*factor, dh=video.videoHeight*factor, x=(w-dw)/2,y=(h-dh)/2;
 ctx.drawImage(video,x,y,dw,dh);
 if(config.scene==='invio:mat-ho-sao' && (config.fx.wave||0)>0) {
  const wave=config.fx.wave||0; for(let sy=Math.floor(h*.65);sy<h;sy+=4) { const shift=Math.sin(sy*.055+tMs*.0018)*wave*2;ctx.drawImage(video,0,Math.max(0,(sy-y)/factor),video.videoWidth,4/factor,x+shift,sy,dw,4); }
 }
 const density=Math.max(0,Math.min(3,config.fx.density)); const rain=Math.max(0,config.fx.rain); const n=Math.round(density*32);
 ctx.save(); const spot=Math.max(0,config.fx.spot||0); if(spot){const glow=ctx.createRadialGradient(w*.5,h*.2,0,w*.5,h*.2,w*.45);glow.addColorStop(0,`rgba(255,235,180,${Math.min(.2,spot*.07)})`);glow.addColorStop(1,'rgba(255,235,180,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);} ctx.fillStyle='#fff6db'; for(let i=0;i<n;i++){ const seed=Math.sin((i+1)*127.1+config.seed*17.7)*43758.5453;const px=(seed-Math.floor(seed))*w;const seed2=Math.sin((i+1)*311.7+config.seed)*12753.5;const py=(seed2-Math.floor(seed2))*h*.65;ctx.globalAlpha=.15+.55*(.5+.5*Math.sin(tMs*.0015+i));ctx.fillRect(px,py,Math.max(1,w*.0015),Math.max(1,h*.002)); }
 ctx.strokeStyle='#fff3da';ctx.globalAlpha=.22;for(let i=0;i<Math.round(rain*5);i++){let px=((i*197+tMs*.035)%w),py=((i*89+tMs*.09)%h);ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-w*.012,py+h*.018);ctx.stroke();}ctx.restore();
}
/** Cùng bộ dựng cho preview và xuất; thời gian do bên gọi cung cấp. */
export function createReferenceLedRenderer(canvas:HTMLCanvasElement, initial:LedConfigV2, size:{width:number;height:number}):FrameRenderer & {update(config:LedConfigV2):void;resize(width:number,height:number):void} {
 let config=initial;
 const scene=referenceScenes.find(x=>x.id===config.scene);
 if(!scene) throw new Error('Mẫu LED tham chiếu không tồn tại');
 canvas.width=size.width;canvas.height=size.height;
 const ctx=canvas.getContext('2d')!;if(!ctx)throw new Error('Không hỗ trợ Canvas 2D');
 let ready:Promise<void>|undefined, disposed=false, steps=0;
 let effect: {canvas:HTMLCanvasElement;sky?:HTMLCanvasElement;resize(w:number,h:number):void;step(dt:number):void;draw():void;dispose():void} | undefined;
 function resetEffect(){
  effect?.dispose();
  const layer=document.createElement('canvas');
  const settings={density:Math.max(0,config.fx.density),speed:Math.max(0,config.fx.speed),rain:Math.max(0,config.fx.rain),meteors:Math.max(0,config.fx.rain),wave:Math.max(0,config.fx.wave??1),spot:Math.max(0,config.fx.spot??1)};
  const factory=config.scene==='invio:mat-ho-sao'?scene3:config.scene==='invio:sanh-sao'?scene2:scene1;
  const created=factory(layer,settings,config.seed);created.resize(canvas.width,canvas.height);effect=created;steps=0;
 }
 const fonts:Record<string,string>={'great-vibes':'Great Vibes','pinyon-script':'Pinyon Script','dancing-script':'Dancing Script'};
 function drawText(tMs:number,x:number,y:number,w:number,h:number,side=false){
  const first=(name:string)=>name.trim().split(/\s+/).pop()?.charAt(0).toUpperCase()||'';
  const mono=config.monogram.enabled?(config.monogram.mode==='custom'?config.monogram.text:`${first(config.text.a)} & ${first(config.text.b)}`):'';
  const names=[config.text.a,config.text.amp,config.text.b].filter(Boolean).join(' ');
  const title=[mono,config.text.title,names].filter(Boolean);
  const date=[config.text.date,config.text.lunar].filter(Boolean);
  const family=[...config.family.groom,...config.family.bride].filter(Boolean);
  const groups=[title,date,family,config.text.message?[config.text.message]:[]].filter(g=>g.length);
  let lines=side?[mono,names,config.text.date].filter(Boolean):groups.flat();
  let alpha=1;
  if(!side&&config.mode==='cycle'&&groups.length){const index=Math.floor(tMs/6500)%groups.length;lines=groups[index];const phase=tMs%6500;alpha=Math.min(1,phase/750,(6500-phase)/750);}
  const unit=Math.min(w,h)*config.scale;ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=config.tone||'#fff2d0';ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=h*.012;ctx.globalAlpha=Math.max(0,alpha);
  const cx=x+w*(.5+config.offset.x/100),cy=y+h*(.5+config.offset.y/100), spacing=unit*(side?.105:.09);
  lines.forEach((line,i)=>{const isNames=line===names;const familyName=isNames?config.fonts.names:line===config.text.title?config.fonts.title:line===config.text.date?config.fonts.date:config.fonts.message;const family=fonts[familyName]||familyName||'serif';ctx.font=`${unit*(isNames?.085:.038)}px "${family.replace(/"/g,'')}", serif`;ctx.fillText(line,cx,cy+(i-(lines.length-1)/2)*spacing,w*.86);});ctx.restore();
 }
 return {
  prepare(){const selected=[...new Set(Object.values(config.fonts).map(f=>fonts[f]||f||'serif'))];const fontReady=Promise.all(selected.filter(f=>!['serif','sans-serif','monospace','system-ui','cursive'].includes(f)).map(async family=>{const spec=`400 48px "${family.replace(/"/g,'')}"`,sample='Nguyễn Ánh Đặng ăâđêôơư';/* WebKit có thể treo FontFaceSet.load: giới hạn 8s rồi xác nhận bằng fonts.check */const faces=await Promise.race([document.fonts.load(spec,sample),new Promise<'timeout'>(r=>setTimeout(()=>r('timeout'),8000))]);if(faces==='timeout'?!document.fonts.check(spec,sample):!faces.length)throw new Error('Không tải được font LED: '+family);}));return ready ??= fontReady.then(()=>{if(disposed)throw new Error('Bộ dựng LED đã đóng');if(!effect)resetEffect()});},
  async prepareFrame(tMs){await this.prepare();const target=Math.floor(Math.max(0,tMs)*60/1000);if(target<steps)resetEffect();while(steps<target){effect!.step(1/60);steps++;}},
  draw(tMs){const w=canvas.width,h=canvas.height;if(!effect)throw new Error('Bộ dựng LED chưa sẵn sàng');effect.draw();ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);if(effect.sky)ctx.drawImage(effect.sky,0,0,w,h);ctx.drawImage(effect.canvas,0,0,w,h);if(config.ratio==='stage3'){const side=(9/16)/(16/9+2*(9/16)+.05)*w,gap=.025/(16/9+2*(9/16)+.05)*w;ctx.save();ctx.fillStyle='#05050a';ctx.fillRect(side,0,gap,h);ctx.fillRect(w-side-gap,0,gap,h);ctx.restore();drawText(tMs,0,0,side,h,true);drawText(tMs,side+gap,0,w-2*(side+gap),h);drawText(tMs,w-side,0,side,h,true);}else drawText(tMs,0,0,w,h);},
  update(next){const changed=next.scene!==config.scene||next.seed!==config.seed||JSON.stringify(next.fx)!==JSON.stringify(config.fx);const fontsChanged=JSON.stringify(next.fonts)!==JSON.stringify(config.fonts);config=next;if(changed&&effect)resetEffect();if(fontsChanged)ready=undefined;},resize(width,height){canvas.width=width;canvas.height=height;if(effect)resetEffect();},
  dispose(){disposed=true;effect?.dispose();effect=undefined;}
 };
}
