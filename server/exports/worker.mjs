import {chromium} from 'playwright';
import fs from 'node:fs';import path from 'node:path';
import {once} from 'node:events';
import {startEncoder,resolveMedia} from './ffmpeg.mjs';
import {browserPath} from './browser.mjs';
import {selectExportAudio} from './audio.mjs';
export async function renderJob(job,{origin,token,dir,root,uploads,signal,onProgress}){
 const {wedding,request,size,durationSeconds}=job;
 let browser,encoder;const file=path.join(dir,'output.part.mp4');
 const abort=()=>{encoder?.kill();void browser?.close().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
 try {
  const music=selectExportAudio(wedding,request.kind);
  const synth=music?.source==='synth'||music?.src?.startsWith('synth:');
  let audio=!synth&&music?.src?resolveMedia(music.src,{root,uploads}):null;
  if(signal.aborted)throw new Error('Đã hủy xuất video');
  browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1,extraHTTPHeaders:{'x-export-token':token}});
  const errors=[];
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();errors.push(url);return route.abort('blockedbyclient');});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',req=>{if(!signal.aborted)errors.push(req.url()+': '+(req.failure()?.errorText||'không tải được'));});
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url()+': HTTP '+res.status());});
  await page.goto(`${origin}/__render/${job.id}`,{waitUntil:'load',timeout:30_000});
  await page.waitForFunction(()=>window.__exportReady||window.__exportError,{timeout:45_000});
  const prepareError=await page.evaluate(()=>window.__exportError);if(prepareError)throw new Error(prepareError);
  if(errors.length)throw new Error('Renderer lỗi hoặc gọi tài nguyên ngoài máy: '+errors[0]);
  if(synth){const wav=await page.evaluate(()=>window.__exportAudio);if(!wav)throw new Error('Không tạo được nhạc tổng hợp');audio=path.join(dir,'audio.wav');fs.writeFileSync(audio,Buffer.from(wav,'base64'));}
  encoder=startEncoder({file,audio,duration:durationSeconds,...size,volume:Math.max(0,Math.min(1,music?.volume??1)),signal});
  const frames=Math.ceil(durationSeconds*30);
  for(let index=0;index<frames;index++){
   if(signal.aborted)throw new Error('Đã hủy xuất video');
   const png=await page.evaluate(async t=>{await window.__frameRenderer.prepareFrame(t);window.__frameRenderer.draw(t);return document.querySelector('canvas').toDataURL('image/png').split(',')[1];},index*1000/30);
   if(errors.length)throw new Error('Không tải được tài nguyên: '+errors[0]);
   if(!encoder.input.write(Buffer.from(png,'base64')))await Promise.race([once(encoder.input,'drain'),encoder.done.then(()=>{throw new Error('FFmpeg kết thúc sớm');})]);
   if(index%15===0)onProgress((index+1)/frames*.94);
  }
  encoder.input.end();await encoder.done;if(signal.aborted)throw new Error('Đã hủy xuất video');
  const final=path.join(dir,'output.mp4');fs.renameSync(file,final);onProgress(1);return final;
 } finally {signal.removeEventListener('abort',abort);encoder?.input.destroy();if(signal.aborted)encoder?.kill();await browser?.close().catch(()=>{});try{fs.unlinkSync(file)}catch{}try{fs.unlinkSync(path.join(dir,'audio.wav'))}catch{}}
}
