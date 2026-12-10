// Capture ONLY archived source pages in an isolated browser. All requests are fulfilled
// from the verified archive; no source runtime is shipped with the application.
// Dùng: node scripts/capture-reference-baselines.mjs [--states=closed,open,scroll] [id ...]
//  - closed: màn đầu 1s sau khi tải.
//  - open:   bấm màn mở (nếu mẫu có) rồi chờ hoạt ảnh xong.
//  - scroll: sau khi mở, cuộn 1, 2, 3 màn hình (scroll-1..3), chờ hiệu ứng hiện dần.
// Kết quả GỘP vào source-manifest.json theo (id, viewport, state); dòng đã có của trạng thái
// không chụp lại được giữ nguyên để không làm đổi hash baseline cũ.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {chromium} from 'playwright';import {browserPath} from '../server/exports/browser.mjs';
const root=path.resolve('research/invio-assets');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const catalog=JSON.parse(fs.readFileSync(path.join(root,'reference-data.json'),'utf8'));
const generated=JSON.parse(fs.readFileSync('src/assets/reference.generated.json','utf8'));
const urls=new Map(manifest.downloadedAssets.map(a=>[a.url,a]));
const paths=new Map(manifest.downloadedAssets.filter(a=>a.url.startsWith('https://invio.click/')).map(a=>[new URL(a.url).pathname,a]));
const args=process.argv.slice(2);
const states=new Set((args.find(a=>a.startsWith('--states='))||'--states=closed').slice(9).split(','));
const selected=args.filter(a=>!a.startsWith('--'));const ids=catalog.templates.items.filter(t=>!selected.length||selected.includes(t.id)).map(t=>t.id);
const viewports=[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}];
const output=path.resolve('tests/visual/baselines');fs.mkdirSync(output,{recursive:true});
const manifestFile=path.join(output,'source-manifest.json');
const previous=fs.existsSync(manifestFile)?JSON.parse(fs.readFileSync(manifestFile,'utf8')):[];
const keyOf=r=>`${r.id}@${r.viewport?.width}x${r.viewport?.height}@${r.state||'closed'}`;
const report=new Map(previous.map(r=>[keyOf(r),r]));
const SCROLL_STEPS=[1,2,3];
// Nhạc tự phát phải luôn ở trạng thái đang phát (như bản local): bỏ chặn tự phát của trình duyệt, rồi bắt buộc thấy .on (xem MUSIC bên dưới).
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--autoplay-policy=no-user-gesture-required']});
try {for(const id of ids){for(const viewport of viewports){
 const context=await browser.newContext({viewport});const missing=new Set();
 await context.route('**/*',async route=>{
  const url=route.request().url();const asset=urls.get(url)||(url.startsWith('https://invio.click/')?paths.get(new URL(url).pathname):null);
  if(asset&&fs.existsSync(path.join(root,asset.file)))return route.fulfill({status:200,contentType:asset.contentType||undefined,path:path.join(root,asset.file),headers:{'access-control-allow-origin':'*'}});
  if(generated.assets.some(a=>a.replacementFor===url))return route.fulfill({status:404,body:''}); // nguồn thật trả 404 ở đây; ảnh thay thế chỉ dùng trong app
  if(/google-analytics|googletagmanager|cloudflareinsights|\/api\//i.test(url))return route.abort();
  if(!url.startsWith('data:')&&!url.startsWith('blob:'))missing.add(url);return route.abort();
 });
 // Bản cá nhân không có banner cookie/analytics: ghi sẵn lựa chọn "chỉ cần thiết" để banner nguồn không che nội dung.
 await context.addInitScript(()=>{try{localStorage.setItem('invio-consent',JSON.stringify({analytics:false,at:Date.now(),v:1}))}catch{}});
 await context.addInitScript(()=>{let seed=1234567;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};});
 const page=await context.newPage();const sourceUrl=`https://invio.click/mau/${id}/xem`;const source=paths.get(new URL(sourceUrl).pathname);
 fs.mkdirSync(path.join(output,id),{recursive:true});
 const shot=async(state,extra={})=>{const name=`${id}/${viewport.width}x${viewport.height}-${state}.png`;const png=await page.screenshot({path:path.join(output,name),animations:'disabled'});
  report.set(keyOf({id,viewport,state}),{id,viewport,state,sourceUrl,sourceHtmlSha256:source?.sha256,baseline:name,baselineSha256:crypto.createHash('sha256').update(png).digest('hex'),missing:[...missing],capturedAt:new Date().toISOString(),review:'pending',...extra});};
 // 3,5s: hoạt ảnh mở đầu (GSAP, tối đa ~1,85s) và nhạc tự phát của nguồn đã ổn định; 1s cho kết quả khác nhau giữa các lần chụp.
 try {await page.goto(sourceUrl,{waitUntil:'load',timeout:30000});await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(3500);
  // Ổn định trước khi chụp: ảnh đang hiển thị đã giải mã; nhạc tự phát (WebAudio) có lúc chậm, chờ thêm tối đa 3s.
  await page.evaluate(async()=>{const vis=Array.from(document.images).filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight;});await Promise.all(vis.map(i=>i.decode().catch(()=>{})));});
  // Lần tải đầu (bộ đệm trống) nhạc nguồn đôi khi chưa kịp phát; khi đó tải lại một lần và ghi chú vào manifest.
  // Nếu vẫn chưa phát thì BÁO LỖI cho dòng này (không chụp ảnh nút nhạc ở trạng thái bị chặn: "Chạm để bật nhạc", SOUND OFF, chú thích đĩa).
  const MUSIC='.dk-music.on, .lx-music.on';let musicRetry=false;
  const musicPlaying=()=>page.locator(MUSIC).first().waitFor({state:'attached',timeout:8000}).then(()=>true).catch(()=>false);
  const hasMusic=await page.locator('.dk-music, .lx-music').count()>0;
  if(hasMusic&&!(await musicPlaying())){
   musicRetry=true;await page.reload({waitUntil:'load'});await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(3500);
   await page.evaluate(async()=>{const vis=Array.from(document.images).filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight;});await Promise.all(vis.map(i=>i.decode().catch(()=>{})));});
   if(!(await musicPlaying()))throw new Error('nhạc nguồn không tự phát (.dk-music.on không xuất hiện sau khi tải lại); không chụp trạng thái bị chặn');
  }
  if(states.has('closed'))await shot('closed',musicRetry?{note:'tải lại một lần vì nhạc nguồn chưa tự phát ở lần tải đầu'}:{});
  if(states.has('open')||states.has('scroll')){
   // Màn mở: .lx-gate, hoặc section màn mở không mang lx-gate (vintage-1); nút mở nằm trong bìa: [data-opener].
   const GATE='.lx-gate, .tpl-root > section[class*="style_gate__"]';
   const gate=page.locator(GATE).first();const hasGate=await gate.count()>0&&await gate.isVisible();
   const opener=page.locator('.tpl-root > :not(.lx-gate) [data-opener]').first();const hasOpener=!hasGate&&await opener.count()>0;
   if(hasGate){const target=page.locator(`:is(${GATE}) :is(button, [role=button])`).first();
    if(await target.count())await target.click({timeout:5000,force:true});else await gate.click({timeout:5000,force:true});
    // Chờ màn mở rời đi xong (gỡ khỏi DOM, mở khoá cuộn); nhấn phím để huỷ lượt tự cuộn sắp chạy; chờ 1,5s rồi chụp.
    await page.locator(GATE).first().waitFor({state:'detached',timeout:10000}).catch(()=>{});
    await page.waitForTimeout(300);await page.keyboard.press('Shift');await page.waitForTimeout(1500);await page.evaluate(()=>document.fonts.ready);
    if(states.has('open'))await shot('open',{action:'click gate, wait detached, Shift, 1500ms'});}
   else if(hasOpener){await opener.click({timeout:5000,force:true});
    await page.waitForTimeout(300);await page.keyboard.press('Shift');await page.waitForTimeout(4200);await page.evaluate(()=>document.fonts.ready);
    if(states.has('open'))await shot('open',{action:'click [data-opener], Shift, 4500ms'});}
   // Nguồn tự cuộn sau khi mở; phím bấm dừng tính năng này. Viên trạng thái tự cuộn được ẩn (ghi trong manifest).
   await page.keyboard.press('Shift');await page.addStyleTag({content:'div[role=status].fixed{display:none!important}'});
   if(states.has('scroll'))for(const step of SCROLL_STEPS){
    await page.evaluate(k=>window.scrollTo({top:k*window.innerHeight,behavior:'instant'}),step);
    await page.waitForTimeout(1800);await shot(`scroll-${step}`,{action:`${hasGate||hasOpener?'open, ':''}stop autoscroll, scrollTo ${step}×viewport`,masked:['autoscroll-status-pill']});}
  }
  report.delete(keyOf({id,viewport,state:'error'}));
 }catch(error){report.set(keyOf({id,viewport,state:'error'}),{id,viewport,state:'error',error:String(error),missing:[...missing],review:'pending'});}
 await context.close();
}console.log('Captured source baseline:',id);}}
finally{await browser.close();fs.writeFileSync(manifestFile,JSON.stringify([...report.values()],null,2));
 const failed=[...report.values()].filter(r=>r.state==='error'&&ids.includes(r.id));
 if(failed.length){console.error(`${failed.length} dòng lỗi:\n - ${failed.map(r=>`${r.id} ${r.viewport.width}x${r.viewport.height}: ${r.error}`).join('\n - ')}`);process.exitCode=1;}}
