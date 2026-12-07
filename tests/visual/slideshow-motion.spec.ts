import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {browserModule} from '../helpers/browser-module';
import {buildFingerprint} from '../../scripts/lib/parity-evidence.mjs';

const baselineDir=path.resolve('tests/visual/slideshow-motion-baselines');
const source=JSON.parse(fs.readFileSync(path.join(baselineDir,'source-manifest.json'),'utf8'));
const assets=JSON.parse(fs.readFileSync('src/assets/reference.generated.json','utf8')).assets;
const local=new Map(assets.map((a:any)=>[new URL(a.sourceUrl).pathname,a.localUrl]));
const sha=(value:Buffer|string)=>crypto.createHash('sha256').update(value).digest('hex');
let engine:string,schema:string,rendererSha256:string,schemaSha256:string;
test.beforeAll(async()=>{
 expect(sha(fs.readFileSync(path.join('research/invio-assets/files/invio.click',source.chunkPath)))).toBe(source.originalChunkSha256);
 for(const asset of source.photoAssets) expect(sha(fs.readFileSync(path.join('research/invio-assets',asset.file)))).toBe(asset.sha256);
 [engine,schema]=await Promise.all([browserModule('src/slideshow/engine.ts','MotionEngine'),browserModule('src/slideshow/schema.ts','MotionSchema')]);
 rendererSha256=sha(engine);schemaSha256=sha(schema);
});
for(const row of source.scenes) test(`source slideshow motion ${row.baseline}`,async({page},info)=>{
 const fingerprint=buildFingerprint(path.resolve('dist'));
 expect(fingerprint).toBeTruthy();
 expect(sha(fs.readFileSync(path.join(baselineDir,row.baseline)))).toBe(row.sha256);
 await page.setViewportSize(source.dimensions[0]);
 await page.goto('/');
 await page.addScriptTag({content:engine});await page.addScriptTag({content:schema});
 const scenes=row.scenes.map((s:any,i:number)=>({id:s.id,layoutId:s.layout,photos:s.photos.map((url:string)=>{const value=local.get(new URL(url).pathname);if(!value)throw Error('Missing local fixture '+url);return value;}),text:s.texts,duration:row.plan.durs[i],transition:i?row.id:'fade',motion:row.motion}));
 await page.evaluate(async({source,row,scenes})=>{
  const {drawV2Frame,ensureFonts,ensureSourceFonts,loadImages}=(window as any).MotionEngine;
  const config=(window as any).MotionSchema.migrateSlideshow({schemaVersion:2,presetId:source.template.id,effectPackId:row.effect,scenes});
  const canvas=document.createElement('canvas');canvas.id='motion-comparison';canvas.width=source.dimensions[0].width;canvas.height=source.dimensions[0].height;
  Object.assign(canvas.style,{position:'fixed',left:'0',top:'0',width:`${canvas.width}px`,height:`${canvas.height}px`,zIndex:'2147483647'});document.body.append(canvas);
  await ensureFonts();await ensureSourceFonts();const images=await loadImages(scenes.flatMap((s:any)=>s.photos));
  drawV2Frame(canvas.getContext('2d'),config,row.time*1000,images,null);
 },{source,row,scenes});
 const png=await page.locator('#motion-comparison').screenshot({animations:'disabled'});
 const dir=path.resolve('test-results/slideshow-motion-parity');fs.mkdirSync(dir,{recursive:true});
 const actual=path.join(dir,row.baseline);fs.writeFileSync(actual,png);
 let passed=false;
 try { expect(png).toMatchSnapshot([row.baseline],{threshold:.2,maxDiffPixelRatio:.01});passed=true; }
 finally {
  fs.writeFileSync(actual.replace('.png','.json'),JSON.stringify({phase:'motion',group:row.group,id:row.id,time:row.time,baseline:row.baseline,baselineSha256:row.sha256,buildFingerprint:fingerprint,buildFingerprintAfter:buildFingerprint(path.resolve('dist')),rendererSha256,schemaSha256,localImage:path.relative(process.cwd(),actual),localSha256:sha(png),passed,checkedAt:new Date().toISOString(),artifacts:info.outputDir},null,2));
 }
 expect(buildFingerprint(path.resolve('dist'))).toBe(fingerprint);
});
