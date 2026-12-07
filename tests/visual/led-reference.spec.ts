import {test,expect} from '@playwright/test';
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {browserModule} from '../helpers/browser-module';
import {buildFingerprint} from '../../scripts/lib/parity-evidence.mjs';
const dir=path.resolve('tests/visual/led-baselines');
const source=JSON.parse(fs.readFileSync(path.join(dir,'source-manifest.json'),'utf8'));
let engine:string,config:string,rendererSha256:string,configSha256:string;
test.beforeAll(async()=>{[engine,config]=await Promise.all([browserModule('src/led/reference/renderer.ts','LedBaselineEngine'),browserModule('src/led/reference/config.ts','LedBaselineConfig')]);rendererSha256=crypto.createHash('sha256').update(engine).digest('hex');configSha256=crypto.createHash('sha256').update(config).digest('hex');});
const groups=new Map<string,any[]>();for(const row of source.rows){const key=`${row.scene} ${row.ratio}`;groups.set(key,[...(groups.get(key)||[]),row]);}
for(const [label,rows] of groups)test(`LED source background ${label}`,async({page},info)=>{
 test.setTimeout(90000);const fingerprint=buildFingerprint(path.resolve('dist'));
 await page.setViewportSize(rows[0].size);await page.goto('/');
 await page.addScriptTag({content:engine});await page.addScriptTag({content:config});
 await page.evaluate(async({row,seed})=>{
  const canvas=document.createElement('canvas');canvas.id='led-source-comparison';document.body.append(canvas);
  Object.assign(canvas.style,{position:'fixed',left:'0',top:'0',width:`${row.size.width}px`,height:`${row.size.height}px`,zIndex:'2147483647'});
  // Capture background shaders alone; stage3 here is its full-width viewport, without text/panel separators.
  const cfg=(window as any).LedBaselineConfig.migrateLedConfig({scene:row.scene,ratio:'16:9',seed,scale:0,fonts:{names:'serif',title:'serif',date:'serif',message:'serif'}});
  const renderer=(window as any).LedBaselineEngine.createReferenceLedRenderer(canvas,cfg,row.size);await renderer.prepare();(window as any).__ledBaseline=renderer;
 },{row:rows[0],seed:source.seed});
 const failures=[];
 for(const row of rows){
  expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,row.baseline))).digest('hex')).toBe(row.baselineSha256);
  await page.evaluate(async t=>{await (window as any).__ledBaseline.prepareFrame(t);(window as any).__ledBaseline.draw(t);},row.tMs);
  const png=await page.locator('#led-source-comparison').screenshot({animations:'disabled'});
  const resultDir=path.resolve('test-results/led-parity');fs.mkdirSync(resultDir,{recursive:true});const actual=path.join(resultDir,row.baseline);fs.writeFileSync(actual,png);
  let passed=true;try{expect(png).toMatchSnapshot(row.baseline,{threshold:.2,maxDiffPixelRatio:.01});}catch(error){passed=false;failures.push(row.baseline);}
  fs.writeFileSync(actual.replace('.png','.json'),JSON.stringify({...row,phase:'background-only',passed,rendererSha256,configSha256,buildFingerprint:fingerprint,buildFingerprintAfter:buildFingerprint(path.resolve('dist')),localImage:path.relative(process.cwd(),actual),localSha256:crypto.createHash('sha256').update(png).digest('hex'),checkedAt:new Date().toISOString(),artifacts:info.outputDir},null,2));
 }
 await page.evaluate(()=>(window as any).__ledBaseline.dispose());expect(buildFingerprint(path.resolve('dist'))).toBe(fingerprint);expect(failures).toEqual([]);
});
