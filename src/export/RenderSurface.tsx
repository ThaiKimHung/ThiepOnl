import {useEffect,useRef} from 'react';
import {useParams} from 'react-router-dom';
import {normalize} from '../lib/defaults';
import {createSlideshowRenderer} from '../slideshow/engine';
import {readSS} from '../slideshow/types';
import {migrateSlideshow} from '../slideshow/schema';
import {renderSynthWav} from '../slideshow/synth';
import {createLedRenderer} from '../led/renderer';
import type {FrameRenderer} from './types';
declare global {interface Window {__exportAudio?:string;__exportReady?:boolean;__exportError?:string;__frameRenderer?:FrameRenderer}}
/** Only the worker's HTTP header can read the immutable job snapshot. */
export default function RenderSurface(){
 const {id=''}=useParams();const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let renderer:FrameRenderer|undefined,disposed=false;
  window.__exportReady=false;window.__exportError=undefined;window.__exportAudio=undefined;
  (async()=>{
   try{
    const response=await fetch(`/api/internal/exports/${encodeURIComponent(id)}/snapshot`,{cache:'no-store'});
    const snapshot=await response.json();if(!response.ok)throw new Error(snapshot.error||'Không có quyền dựng video');
    if(disposed)return;
    const wedding=normalize(snapshot.wedding);const {size,request}=snapshot;
    canvas.current!.width=size.width;canvas.current!.height=size.height;
    if(request.kind==='slideshow'){
     const raw=wedding.slideshow;const config=raw?.schemaVersion===2?migrateSlideshow(raw):readSS(wedding);config.aspect=request.aspect;
     renderer=createSlideshowRenderer(canvas.current!,config,wedding);
    }else renderer=createLedRenderer(canvas.current!,{...wedding,led:{...wedding.led,ratio:request.aspect}},size);
    await renderer.prepare();
    const audio=request.kind==='slideshow'?wedding.slideshow?.music:wedding.led?.audio;
    const cfg=audio as {src?:string;enabled?:boolean;source?:string;trackId?:string}|undefined;
    const music=request.kind==='led'&&cfg?.source==='wedding'?wedding.music:cfg;
    if((request.kind==='slideshow'||cfg?.enabled)&&music&&(music.src?.startsWith('synth:')||cfg?.source==='synth')){
      const wav=await renderSynthWav(cfg?.trackId||music.src?.replace(/^synth:/,'')||'');
      window.__exportAudio=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Không tạo được nhạc tổng hợp'));reader.readAsDataURL(wav);});
    }
    if(disposed){renderer.dispose();return;}
    window.__frameRenderer=renderer;window.__exportReady=true;
   }catch(e){if(!disposed)window.__exportError=(e as Error).message;}
  })();
  return()=>{disposed=true;renderer?.dispose();window.__frameRenderer=undefined;window.__exportReady=false;};
 },[id]);
 return <canvas ref={canvas} style={{display:'block',margin:0}} aria-label="Khung xuất video"/>;
}
