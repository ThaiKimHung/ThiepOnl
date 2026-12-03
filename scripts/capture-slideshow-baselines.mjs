// Capture static slideshow scenes from the archived Invio runtime, never the local renderer.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parse } from '@babel/parser';
import { chromium } from 'playwright';
import { browserPath } from '../server/exports/browser.mjs';

const root = path.resolve('research/invio-assets');
const output = path.resolve('tests/visual/slideshow-baselines');
const chunkPath = '/_next/static/chunks/7331-6cb2f9c133a8d84c.js';
const chunk = fs.readFileSync(path.join(root, 'files/invio.click', chunkPath), 'utf8');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const names = ['H','_','R','e$','e2','eJ','eX','eO','eV','tb','te','tr','X','O'];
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
const dimensions = [{width:480,height:270},{width:270,height:480},{width:360,height:360}];
const report = {sourceUrl:'https://invio.click/trinh-chieu', chunkPath, originalChunkSha256:hash(chunk), instrumentedChunkSha256:hash(instrumented), captureMethod:'Babel AST locates module 87331 and its webpack export registration; only a __baseline getter exposes original closure symbols. H is unchanged; single uses the source preview cover crop.', info, photoUrls, dimensions, capturedAt:new Date().toISOString(), scenes:[], missing:[]};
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
  return {layouts:b.R, presets:b.e$.map(x=>({id:x.id,name:x.name,styleId:x.styleId,backdrop:x.backdrop,body:x.body,opening:x.opening})),style,template,settings,pal,actualFontMeta};
 }, {info,photoUrls});
 Object.assign(report,config);
 if (Object.keys(config.layouts).length !== 28) throw Error(`Expected 28 layouts, got ${Object.keys(config.layouts).length}`);
 for (const [layout, definition] of Object.entries(config.layouts)) for (const size of dimensions) {
  const result = await page.evaluate(async ({layout,size}) => {
   const b=window.__sourceBaseline, c=window.__baselineConfig;
   const scene={id:'fixture',layout,photos:c.photoUrls.slice(0,b.R[layout].photos),texts:b.te(layout,c.info,0,c.style.card.kicker,c.style.card.outro)};
   const loader=async (url,max)=>b.O(await b.X(url),max);
   let bitmap;
   if (layout==='single') {
    const image=await loader(scene.photos[0],Math.round(2.2*Math.max(size.width,size.height)));
    const canvas=document.createElement('canvas'); canvas.width=size.width; canvas.height=size.height;
    const ctx=canvas.getContext('2d'); ctx.fillStyle='#1A1416'; ctx.fillRect(0,0,canvas.width,canvas.height);
    const scale=Math.max(canvas.width/image.width,canvas.height/image.height);
    ctx.drawImage(image,(canvas.width-image.width*scale)/2,(canvas.height-image.height*scale)/2,image.width*scale,image.height*scale); image.close();
    bitmap=await createImageBitmap(canvas);
   } else bitmap=await b.H(scene,size.width,size.height,c.pal,c.fonts,loader);
   let canvas=document.getElementById('__source_baseline_canvas');
   if (!canvas) {canvas=document.createElement('canvas');canvas.id='__source_baseline_canvas';document.body.append(canvas)}
   canvas.width=size.width;canvas.height=size.height;Object.assign(canvas.style,{position:'fixed',left:'0',top:'0',zIndex:'2147483647',width:`${size.width}px`,height:`${size.height}px`});
   canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();return scene;
  }, {layout,size});
  const filename=`${layout}-${size.width}x${size.height}.png`;
  const png=await page.locator('#__source_baseline_canvas').screenshot({path:path.join(output,filename),animations:'disabled'});
  report.scenes.push({layout,size,scene:result,baseline:filename,sha256:hash(png),renderer:layout==='single'?'source preview cover crop':'source H'});
 }
 report.missing=[...missing];
 await context.close();
} finally {
 await browser.close();
 fs.writeFileSync(path.join(output,'source-manifest.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(`Captured ${report.scenes.length} static scenes; ${report.missing.length} missing requests`);
