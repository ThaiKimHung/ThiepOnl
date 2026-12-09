// Capture dynamic slideshow frames from the archived Invio runtime, never the local renderer.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parse } from '@babel/parser';
import { chromium } from 'playwright';
import { browserPath } from '../server/exports/browser.mjs';

const root = path.resolve('research/invio-assets');
const output = path.resolve('tests/visual/slideshow-motion-baselines');
const chunkPath = '/_next/static/chunks/7331-6cb2f9c133a8d84c.js';
const chunk = fs.readFileSync(path.join(root, 'files/invio.click', chunkPath), 'utf8');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const names = ['H','_','R','e$','e2','eJ','eX','eO','eV','tb','te','tr','X','O','en','et','ee','eK','eY','td','e0','q','ty'];
// Locate the module's webpack export registration structurally. Insert only one test getter.
const ast = parse(chunk, { sourceType: 'script' });
const matches = [];
function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'ObjectProperty' && node.key?.value === 87331 && node.value?.type === 'ArrowFunctionExpression') matches.push(node.value);
  for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value);
}
walk(ast.program);
if (matches.length !== 1) throw Error(`Expected one module 87331, found ${matches.length}`);
const moduleNode = matches[0];
const calls = [];
function findExports(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'CallExpression' && node.callee?.type === 'MemberExpression' && node.callee.object?.name === 'n' && node.callee.property?.name === 'd' && node.arguments[0]?.name === 't' && node.arguments[1]?.type === 'ObjectExpression' && node.arguments[1].properties.some(p => p.key?.name === 'SlideshowStudio')) calls.push(node);
  for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(findExports); else if (value && typeof value === 'object') findExports(value);
}
findExports(moduleNode.body);
if (calls.length !== 1) throw Error(`Expected one export registration, found ${calls.length}`);
const insert = calls[0].arguments[1].end - 1;
const instrumented = chunk.slice(0, insert) + `,__baseline:()=>({${names.join(',')}})` + chunk.slice(insert);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const urls = new Map(manifest.downloadedAssets.map(a => [a.url, a]));
const paths = new Map(manifest.downloadedAssets.filter(a => a.url.startsWith('https://invio.click/')).map(a => [new URL(a.url).pathname, a]));
const photoUrls = Array.from({length: 10}, (_, i) => `https://invio.click/tpl/dong-co/demo/album-${String(i + 1).padStart(2, '0')}.webp`);
const info = {groom:'Minh', bride:'Lan', date:'12.12.2026', venue:'Hà Nội'};
const dimensions = [{width:480,height:270}];
const report = {sourceUrl:'https://invio.click/trinh-chieu', chunkPath, originalChunkSha256:hash(chunk), instrumentedChunkSha256:hash(instrumented), captureMethod:'Babel AST locates module 87331 and inserts only a test getter; source en WebGL compositor draws original H and photo bitmaps. No watermark.', clockAdapter:'S1: starts [0,5], durs [5,5], total 10 seconds; destination transition starts at 5 and lasts min(source td override or 1.28, 2.25) seconds. This deliberately differs from source nF overlap timing.', info, photoUrls, dimensions, capturedAt:new Date().toISOString(), scenes:[], missing:[]};
fs.mkdirSync(output, {recursive:true});
report.photoAssets = photoUrls.map(url => { const asset = urls.get(url); if (!asset) throw Error(`Missing fixture ${url}`); const actualSha256 = hash(fs.readFileSync(path.join(root, asset.file))); if (actualSha256 !== asset.sha256) throw Error(`Fixture hash mismatch: ${url}`); return {url, file:asset.file, sha256:actualSha256}; });
const browser = await chromium.launch({headless:true, executablePath:browserPath()});
report.browserVersion = browser.version();
try {
 const context = await browser.newContext({viewport:{width:1440,height:900}, deviceScaleFactor:1});
 const missing = new Set();
 await context.route('**/*', async route => {
  const url = route.request().url();
  const asset = urls.get(url) || (url.startsWith('https://invio.click/') ? paths.get(new URL(url).pathname) : null);
  if (url.startsWith('https://invio.click' + chunkPath)) return route.fulfill({status:200,contentType:'application/javascript',body:instrumented});
  if (asset && fs.existsSync(path.join(root, asset.file))) return route.fulfill({status:200,contentType:asset.contentType||undefined,path:path.join(root,asset.file),headers:{'access-control-allow-origin':'*'}});
  if (!/google-analytics|googletagmanager|cloudflareinsights|\/api\//i.test(url) && !url.startsWith('data:') && !url.startsWith('blob:')) missing.add(url);
  return route.abort();
 });
 await context.addInitScript(() => { localStorage.setItem('invio-consent',JSON.stringify({analytics:false,at:0,v:1})); localStorage.setItem('invio-slideshow-tour-v1','1'); });
 const page = await context.newPage();
 await page.goto(report.sourceUrl, {waitUntil:'load', timeout:30000});
 await page.evaluate(() => document.fonts.ready);
 const config = await page.evaluate(async ({info,photoUrls}) => {
  let req; self.webpackChunk_N_E.push([[Symbol('baseline')],{},r=>{req=r}]);
  const b = req(87331).__baseline;
  window.__sourceBaseline = b;
  const style = b.eJ('hien-dai'), template = b.e2('co-dien'), settings = b.tr;
  const byId = Object.fromEntries([...b.eX,b.eO].map(f=>[f.id,f]));
  const fonts = {display:byId[settings.display],body:byId[settings.body],byId,scale:settings.scale};
  const [r,g,blue] = [0,2,4].map(i=>parseInt(style.card.bg[0].slice(1+i,3+i),16));
  const pal = {bg:style.card.bg,ink:settings.ink??style.card.ink,accent:settings.accent??style.card.accent,dark:.299*r+.587*g+.114*blue<110,theme:template.backdrop};
  await b.eV(b.tb(fonts)); await document.fonts.ready;
  window.__baselineConfig = {fonts,pal,style,template,settings,info,photoUrls};
  const actualFontMeta = Object.fromEntries(Object.entries(byId).map(([id,f])=>[id,{...f, loaded:document.fonts.check(`${f.italic?'italic ':''}${f.weight} 40px ${f.family}`)}]));
  return {transitionSpecs:Object.fromEntries(Object.entries(req(49399).D).map(([id,v])=>[id,{name:v.name,defaultParams:v.defaultParams,paramsTypes:v.paramsTypes}])), durations:b.td, overlayModes:b.eK, effectPacks:b.eY, layouts:b.R, presets:b.e$.map(x=>({id:x.id,name:x.name,styleId:x.styleId,backdrop:x.backdrop,body:x.body,opening:x.opening})),style,template,settings,pal,actualFontMeta};
 }, {info,photoUrls});
 Object.assign(report,config);
 if (Object.keys(config.layouts).length !== 28) throw Error(`Expected 28 layouts, got ${Object.keys(config.layouts).length}`);
 const transitions=['fade','Shutter','Pop','BookOpen','CardSlide','Flash','Glow','LightSweep','Curtain','FilmBurn','fadegrayscale','Directional','burn','Dreamy','DreamyZoom','InvertedPageCurl','heart','directionalwipe','SimpleZoom','LinearBlur','crosswarp'];
 const cases=[];
 for (const id of transitions) {
  const duration=Math.min(config.durations[id]??1.28,2.25);
  for (const progress of [0,.25,.5,.75,1]) cases.push({group:'transition',id,progress,time:5+duration*progress,transitionDuration:duration,effect:'khong',motion:'still',kind:'card'});
 }
 for (const effect of config.effectPacks) for(const time of [0,3,10]) cases.push({group:'effect',id:effect.id,effect:effect.id,time,motion:'still',kind:'card'});
 for (const kind of ['card','photo']) for (const motion of ['in','out','left','right','auto']) for(const time of [0,5,10]) cases.push({group:'motion',id:`${kind}-${motion}`,effect:'khong',kind,motion,time});
 if(cases.length!==159 || transitions.some(id=>!config.transitionSpecs[id])) throw Error('Missing transition definitions or cases');
 await page.evaluate(() => {
  const canvas=document.createElement('canvas');canvas.id='__source_motion_canvas';Object.assign(canvas.style,{position:'fixed',left:'0',top:'0',zIndex:'2147483647',width:'480px',height:'270px'});document.body.append(canvas);
  window.__motionEngine=new window.__sourceBaseline.en(canvas,480,270);
 });
 for(const test of cases) {
  const fixture=await page.evaluate(async test => {
   const b=window.__sourceBaseline,c=window.__baselineConfig,engine=window.__motionEngine;
   const style=b.eJ(test.effect),base=style.card.bg[0],rgb=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16));
   const pal={bg:style.card.bg,ink:style.card.ink,accent:style.card.accent,dark:.299*rgb[0]+.587*rgb[1]+.114*rgb[2]<110,theme:c.template.backdrop};
   const scenes=[{id:'a',layout:test.kind==='photo'?'single':'intro',photos:test.kind==='photo'?[c.photoUrls[0]]:[],texts:b.te(test.kind==='photo'?'single':'intro',c.info,0,style.card.kicker,style.card.outro)}, {id:'b',layout:'framed',photos:[c.photoUrls[1]],texts:b.te('framed',c.info,0,style.card.kicker,style.card.outro)}];
   const load=async(url,max)=>b.O(await b.X(url),max);
   const one=scene=>scene.layout==='single'?{kind:'photo',load:()=>load(scene.photos[0],Math.round(1.15*480))}:{kind:'card',load:()=>b.H(scene,480,270,pal,c.fonts,load)};
   const isTransition=test.group==='transition'; engine.setSlides((isTransition?scenes:scenes.slice(0,1)).map(one));
   await Promise.all((isTransition?[0,1]:[0]).map(i=>engine.ensure(i)));
   const plan=isTransition?{count:2,starts:[0,5],durs:[5,5],tr:[0,test.transitionDuration],transSec:test.transitionDuration,total:10,trans:[null,test.id],motion:['still','still']}:{count:1,starts:[0],durs:[10],tr:[0],transSec:0,total:10,trans:[null],motion:[test.motion==='auto'?null:test.motion]};
   engine.draw(test.time,plan,style);engine.gl.finish();
   return {plan,scenes:isTransition?scenes:scenes.slice(0,1),pal,styleId:style.id};
  }, test);
  const suffix=test.group==='transition'?`p${test.progress}`:`t${test.time}`;
  const filename=`${test.group}-${test.id}-${suffix}.png`;
  const png=await page.locator('#__source_motion_canvas').screenshot({path:path.join(output,filename),animations:'disabled'});
  report.scenes.push({...test,...fixture,baseline:filename,sha256:hash(png)});
 }
 report.missing=[...missing];
 await page.evaluate(()=>window.__motionEngine.dispose());
 await context.close();
} finally {
 await browser.close();
 fs.writeFileSync(path.join(output,'source-manifest.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(`Captured ${report.scenes.length} source compositor frames; ${report.missing.length} missing requests`);
