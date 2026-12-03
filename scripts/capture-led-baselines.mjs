// Source HTML runs only in an isolated capture browser; no source page runtime is shipped.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {chromium} from 'playwright';import {browserPath} from '../server/exports/browser.mjs';import {outputSize} from '../server/exports/ffmpeg.mjs';
const archive=path.resolve('research/invio-assets'),output=path.resolve('tests/visual/led-baselines');
const catalog=JSON.parse(fs.readFileSync(path.join(archive,'manifest.json'),'utf8'));
const urls=new Map(catalog.downloadedAssets.map(a=>[a.url,a])),paths=new Map(catalog.downloadedAssets.filter(a=>a.url.startsWith('https://invio.click/')).map(a=>[new URL(a.url).pathname,a]));
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const report={capturedAt:new Date().toISOString(),method:'Original archived LED HTML, only test step/draw hooks exposed; source Math.random seeded with Mulberry32(1); original rAF suppressed. Background canvases composited at 60 fixed steps/sec. Text/UI excluded; verified separately in local preview/MP4 tests.',seed:1,browserVersion:'',rows:[]};
fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:browserPath()});report.browserVersion=browser.version();
try{
 for(const [scene,file] of [['invio:mat-ho-sao','sao-roi-3'],['invio:sanh-sao','sao-roi-2'],['invio:sao-bang','sao-roi-1']])for(const ratio of ['16:9','4:3','9:16','stage3']){
  const size=outputSize('720p',ratio),url=`https://invio.click/led/${file}.html`,asset=paths.get(new URL(url).pathname);
  const original=fs.readFileSync(path.join(archive,asset.file),'utf8');
  if(original.split('window.__ledApi =').length!==2)throw Error('Expected one LED API: '+file);
  const hooks=file==='sao-roi-1'?'window.__baselineStep=dt=>frame(dt);window.__baselineDraw=()=>frame(0);':'window.__baselineStep=update;window.__baselineDraw=draw;';
  const instrumented=original.replace('window.__ledApi =',hooks+'window.__ledApi =');
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1});const missing=new Set();
  await context.addInitScript(()=>{let state=1;Math.random=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};window.requestAnimationFrame=()=>0;window.cancelAnimationFrame=()=>{};});
  await context.route('**/*',route=>{const requested=route.request().url(),pathname=new URL(requested).pathname;if(pathname===new URL(url).pathname)return route.fulfill({contentType:'text/html',body:instrumented});const found=urls.get(requested)||(requested.startsWith('https://invio.click/')?paths.get(pathname):null);if(found&&fs.existsSync(path.join(archive,found.file)))return route.fulfill({path:path.join(archive,found.file),contentType:found.contentType});if(!/google-analytics|googletagmanager|cloudflareinsights|\/api\//.test(requested))missing.add(requested);return route.abort();});
  const page=await context.newPage();await page.goto(url+'?embed=1',{waitUntil:'load'});await page.waitForFunction(()=>typeof window.__baselineStep==='function');
  let steps=0;
  for(const seconds of [0,3,10,20]){
   const png=await page.evaluate(({advance,size})=>{
    for(let i=0;i<advance;i++)window.__baselineStep(1/60);window.__baselineDraw();
    const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,size.width,size.height);
    for(const layer of document.querySelectorAll('canvas'))ctx.drawImage(layer,0,0,size.width,size.height);
    return canvas.toDataURL('image/png').split(',')[1];
   },{advance:seconds*60-steps,size});steps=seconds*60;
   const name=`${file}-${ratio.replace(':','x')}-${seconds}s.png`,bytes=Buffer.from(png,'base64');fs.writeFileSync(path.join(output,name),bytes);
   report.rows.push({scene,ratio,size,tMs:seconds*1000,sourceUrl:url,sourceHtmlSha256:hash(original),instrumentedHtmlSha256:hash(instrumented),baseline:name,baselineSha256:hash(bytes),missing:[...missing]});
  }
  await context.close();console.log(scene,ratio,'captured');
 }
}finally{await browser.close();fs.writeFileSync(path.join(output,'source-manifest.json'),JSON.stringify(report,null,2)+'\n');}
console.log(`${report.rows.length} independent LED background frames`);
