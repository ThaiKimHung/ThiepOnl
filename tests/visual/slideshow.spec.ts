import {test,expect} from '@playwright/test';
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {browserModule} from '../helpers/browser-module';
import {buildFingerprint} from '../../scripts/lib/parity-evidence.mjs';
const baselineDir=path.resolve('tests/visual/slideshow-baselines');
const source=JSON.parse(fs.readFileSync(path.join(baselineDir,'source-manifest.json'),'utf8'));
const assets=JSON.parse(fs.readFileSync('src/assets/reference.generated.json','utf8')).assets;
const local=new Map(assets.map((a:any)=>[new URL(a.sourceUrl).pathname,a.localUrl]));
let engine:string,schema:string,rendererSha256:string,schemaSha256:string;
test.beforeAll(async()=>{[engine,schema]=await Promise.all([browserModule('src/slideshow/engine.ts','BaselineEngine'),browserModule('src/slideshow/schema.ts','BaselineSchema')]);rendererSha256=crypto.createHash('sha256').update(engine).digest('hex');schemaSha256=crypto.createHash('sha256').update(schema).digest('hex');});
for(const row of source.scenes)test(`source slideshow ${row.layout} ${row.size.width}x${row.size.height}`,async({page},info)=>{
 const fingerprint=buildFingerprint(path.resolve('dist'));
 expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(baselineDir,row.baseline))).digest('hex')).toBe(row.sha256);
 await page.goto('/');
 await page.addScriptTag({content:engine});await page.addScriptTag({content:schema});
 const photos=row.scene.photos.map((url:string)=>{const value=local.get(new URL(url).pathname);if(!value)throw Error('Missing local fixture '+url);return value;});
 await page.evaluate(async({row,source,photos})=>{
  const {drawV2SceneRaster,ensureFonts,ensureSourceFonts,loadImages}=(window as any).BaselineEngine,{migrateSlideshow}=(window as any).BaselineSchema;
  const canvas=document.createElement('canvas');canvas.id='source-comparison';canvas.width=row.size.width;canvas.height=row.size.height;
  Object.assign(canvas.style,{position:'fixed',left:'0',top:'0',width:`${row.size.width}px`,height:`${row.size.height}px`,zIndex:'2147483647'});document.body.append(canvas);
  const config=migrateSlideshow({schemaVersion:2,presetId:source.template.id,effectPackId:source.style.id,scenes:[{id:'fixture',layoutId:row.layout,photos,text:row.scene.texts,duration:5,motion:'still'}]});
  await ensureFonts();await ensureSourceFonts();const images=await loadImages(photos);drawV2SceneRaster(canvas.getContext('2d'),config,config.scenes[0],images,1000,null);
 },{row,source,photos});
 const png=await page.locator('#source-comparison').screenshot({animations:'disabled'});
 const dir=path.resolve('test-results/slideshow-parity');fs.mkdirSync(dir,{recursive:true});
 const actual=path.join(dir,row.baseline);fs.writeFileSync(actual,png);
 let passed=false;
 try{
  expect(png).toMatchSnapshot(row.baseline,{threshold:.2,maxDiffPixelRatio:.01});passed=true;
 }finally{
  fs.writeFileSync(path.join(dir,row.baseline.replace('.png','.json')),JSON.stringify({phase:'scene-raster',layout:row.layout,size:row.size,baselineSha256:row.sha256,buildFingerprint:fingerprint,buildFingerprintAfter:buildFingerprint(path.resolve('dist')),localImage:path.relative(process.cwd(),actual),localSha256:crypto.createHash('sha256').update(png).digest('hex'),rendererSha256,schemaSha256,passed,checkedAt:new Date().toISOString(),artifacts:info.outputDir},null,2));
 }
 expect(buildFingerprint(path.resolve('dist'))).toBe(fingerprint);
});
