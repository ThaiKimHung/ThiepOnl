import {test,expect,chromium} from '@playwright/test';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import net from 'node:net';import {spawn,execFileSync} from 'node:child_process';
import {demoWedding} from '../../src/lib/defaults';
import {browserPath} from '../../server/exports/browser.mjs';
import {browserModule} from '../helpers/browser-module';
let child:ReturnType<typeof spawn>,dir:string,base:string;
test.describe.configure({mode:'serial',timeout:180000});
test.beforeAll(async()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-media-'));const socket=net.createServer();await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));const port=(socket.address() as net.AddressInfo).port;await new Promise<void>(r=>socket.close(()=>r()));base=`http://127.0.0.1:${port}`;child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,DATA_DIR:dir,PORT:String(port),NODE_ENV:'production',ADMIN_KEY:''},stdio:'pipe'});await expect.poll(()=>fetch(base+'/api/auth').then(r=>r.status).catch(()=>0)).toBe(200);
const wedding={...demoWedding(),slug:'media',slideshow:{preset:'album',scenes:[{id:'s',layout:'intro',text:{kicker:'Thiệp cưới',title:'Nguyễn Ánh & Trần Nguyệt',body:'12.12.2026'},photos:[],duration:5,transition:'fade',motion:'still'}],aspect:'16:9',resolution:'1080p',uploads:[],music:{src:'/music/pachelbel-canon.m4a',title:'Canon'},bg:'#222233',accent:'#ffccaa',overlays:[]},led:{schemaVersion:2,scene:'invio:mat-ho-sao',text:{a:'Ánh',b:'Nguyệt',title:'Lễ thành hôn',date:'12.12.2026'},audio:{enabled:false,source:'none',src:''}}};
expect((await fetch(base+'/api/weddings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(wedding)})).ok).toBeTruthy();});
test.afterAll(async()=>{child?.kill('SIGTERM');await new Promise(r=>child.once('exit',r));fs.rmSync(dir,{recursive:true,force:true});});
async function run(body:Record<string,unknown>){const response=await fetch(base+'/api/weddings/media/exports',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'slideshow',baseRevision:0,resolution:'1080p',aspect:'16:9',durationSeconds:.5,...body})});expect(response.status).toBe(202);const initial=await response.json();let job:any;
 await expect.poll(async()=>{job=await (await fetch(base+`/api/exports/${initial.id}`)).json();return ['done','error','cancelled'].includes(job.status);},{timeout:150000,message:'Renderer/FFmpeg must reach a terminal status',intervals:[300,500,1000]}).toBe(true);
 expect(job.status,job.error || 'Renderer/FFmpeg must produce a playable MP4').toBe('done');
 const file=path.join(dir,'exports',job.id,'output.mp4');const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));return {job,file,probe};}
test('actual_mp4_is_h264_30fps_with_aac_audio',async()=>{const {file,probe}=await run({});const video=probe.streams.find((s:any)=>s.codec_type==='video');const audio=probe.streams.find((s:any)=>s.codec_type==='audio');expect(video).toMatchObject({codec_name:'h264',pix_fmt:'yuv420p',width:1920,height:1080,r_frame_rate:'30/1'});expect(audio.codec_name).toBe('aac');expect(Math.abs(Number(probe.format.duration)-.5)).toBeLessThanOrEqual(1/30+.01);
 const samples=execFileSync('ffmpeg',['-v','error','-i',file,'-map','0:a:0','-f','f32le','pipe:1']);let energy=0;for(let i=0;i<samples.length;i+=4)energy+=Math.abs(samples.readFloatLE(i));expect(energy).toBeGreaterThan(1);});
test('actual_4k_and_portrait_use_short_edge_without_fake_audio',async()=>{const patch=await fetch(base+'/api/weddings/media',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({baseRevision:0,changes:{slideshow:{preset:'album',scenes:[{id:'s',layout:'text',text:{title:'Chúc mừng'},photos:[],duration:1,transition:'fade',motion:'still'}],music:{src:''},aspect:'16:9',resolution:'4k',bg:'#fff',accent:'#111',overlays:[],uploads:[]}}})});expect(patch.ok).toBeTruthy();
 const {probe}=await run({baseRevision:1,resolution:'4k',durationSeconds:.1});expect(probe.streams[0]).toMatchObject({width:3840,height:2160,codec_name:'h264'});expect(probe.streams.some((s:any)=>s.codec_type==='audio')).toBe(false);
 const portrait=await run({baseRevision:1,resolution:'720p',aspect:'9:16',durationSeconds:.1});expect(portrait.probe.streams[0]).toMatchObject({width:720,height:1280});});
test('led_renders_background_and_text_with_disabled_audio',async()=>{const {probe}=await run({kind:'led',baseRevision:1,resolution:'720p',durationSeconds:.2});expect(probe.streams[0]).toMatchObject({width:1280,height:720,codec_name:'h264'});expect(probe.streams.some((s:any)=>s.codec_type==='audio')).toBe(false);});

for (const [scene,aspect,width,height] of [
 ['invio:mat-ho-sao','16:9',1280,720],
 ['invio:sanh-sao','4:3',960,720],
 ['invio:sao-bang','9:16',720,1280],
] as const) test(`LED ${scene} exports ten animated seconds at ${aspect}`,async()=>{
 const wedding=await (await fetch(base+'/api/weddings/media')).json();
 const patch=await fetch(base+'/api/weddings/media',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({baseRevision:wedding.revision,changes:{led:{...wedding.led,scene,audio:{enabled:false,source:'upload',src:'/uploads/missing-disabled.mp3'}}}})});
 expect(patch.ok).toBeTruthy();const saved=await patch.json();
 const {file,probe}=await run({kind:'led',baseRevision:saved.revision,resolution:'720p',aspect,durationSeconds:10});
 expect(probe.streams[0]).toMatchObject({width,height,codec_name:'h264',pix_fmt:'yuv420p',r_frame_rate:'30/1',nb_frames:'300'});
 expect(Math.abs(Number(probe.format.duration)-10)).toBeLessThanOrEqual(1/30+.01);
 expect(probe.streams.some((s:any)=>s.codec_type==='audio')).toBe(false);
 const frame=(seconds:string)=>execFileSync('ffmpeg',['-v','error','-ss',seconds,'-i',file,'-frames:v','1','-vf','scale=640:360','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);
 const first=frame('0'),later=frame('5');expect(first.equals(later),'The encoded LED background must advance through time').toBe(false);
 await assertEncodedText(file,saved,{width,height},aspect);
});

async function assertEncodedText(file:string,wedding:any,size:{width:number;height:number},aspect:string){
 const browser=await chromium.launch({headless:true,executablePath:browserPath()});
 try{
  const page=await browser.newPage({viewport:size});await page.goto(base);await page.evaluate(()=>document.fonts.ready);
  await page.addScriptTag({content:await browserModule('src/led/renderer.ts','LedPreviewTest')});
  const [preview,background]=await page.evaluate(async({wedding,size,aspect})=>{
   const {createLedRenderer}=(window as any).LedPreviewTest;
   const render=async(scale?:number)=>{
    // Match the attached preview/export canvas and its inherited text antialiasing.
    const canvas=document.createElement('canvas');document.body.append(canvas);
    const renderer=createLedRenderer(canvas,{...wedding,led:{...wedding.led,ratio:aspect,...(scale===undefined?{}:{scale})}},size);
    try{await renderer.prepare();await renderer.prepareFrame(0);renderer.draw(0);return canvas.toDataURL().split(',')[1];}finally{renderer.dispose();canvas.remove();}
   };
   return [await render(),await render(0)];
  },{wedding,size,aspect});
  const raw=(args:string[],input?:Buffer)=>execFileSync('ffmpeg',['-v','error',...args,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{input,maxBuffer:32*1024*1024});
  const expected=raw(['-i','pipe:0'],Buffer.from(preview,'base64')),plain=raw(['-i','pipe:0'],Buffer.from(background,'base64')),actual=raw(['-i',file]);
  expect(actual.length).toBe(expected.length);let textPixels=0,error=0;
  for(let i=0;i<expected.length;i+=3){
   if(Math.max(...[0,1,2].map(c=>Math.abs(expected[i+c]-plain[i+c])))<=40)continue;
   textPixels++;for(let c=0;c<3;c++)error+=Math.abs(actual[i+c]-expected[i+c]);
  }
  expect(textPixels,'Preview must contain user text distinct from the seeded background').toBeGreaterThan(100);
  if(error/(textPixels*3)>=35){
   fs.writeFileSync(test.info().outputPath('preview.png'),Buffer.from(preview,'base64'));
   fs.writeFileSync(test.info().outputPath('background.png'),Buffer.from(background,'base64'));
   fs.writeFileSync(test.info().outputPath('encoded.png'),execFileSync('ffmpeg',['-v','error','-i',file,'-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1'],{maxBuffer:32*1024*1024}));
  }
  expect(error/(textPixels*3),'Decoded MP4 must preserve preview text pixels within H.264 tolerance').toBeLessThan(35);
 }finally{await browser.close();}
}
