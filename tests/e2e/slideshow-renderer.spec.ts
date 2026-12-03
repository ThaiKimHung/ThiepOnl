import {test,expect} from '@playwright/test';
import {browserModule} from '../helpers/browser-module';

test('all source transition shaders compile and draw in Chromium',async({page})=>{
 await page.goto('/');
 await page.addScriptTag({content:await browserModule('src/slideshow/renderers/compositor.ts','CompositorTest')});
 await page.addScriptTag({content:await browserModule('src/slideshow/renderers/source-transitions.ts','TransitionsTest')});
 const results=await page.evaluate(()=>{
  const a=document.createElement('canvas'),b=document.createElement('canvas'),out=document.createElement('canvas');
  for(const c of [a,b,out]){c.width=160;c.height=90;}
  const ac=a.getContext('2d')!,bc=b.getContext('2d')!,ctx=out.getContext('2d')!;
  ac.fillStyle='#ff3300';ac.fillRect(0,0,160,90);bc.fillStyle='#0044ff';bc.fillRect(0,0,160,90);
  return Object.keys((window as any).TransitionsTest.sourceTransitions).map(id=>{
   ctx.clearRect(0,0,160,90);
   const rendered=(window as any).CompositorTest.compositeSourceTransition(ctx,a,b,id,.5,{});
   const pixels=ctx.getImageData(0,0,160,90).data;
   return {id,rendered,visible:pixels.some((v,i)=>i%4!==3&&v>20)};
  });
 });
 expect(results).toHaveLength(21);
 expect(results.filter(r=>!r.rendered||!r.visible),'Every source shader must actually compile, without Canvas fallback').toEqual([]);
});

test('source drawing core renders 28 layouts in three aspects and replays explicit time',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.addScriptTag({content:await browserModule('src/slideshow/engine.ts','SlideshowRenderTest')});
 await page.addScriptTag({content:await browserModule('src/slideshow/schema.ts','SlideshowSchemaTest')});
 await page.addScriptTag({content:await browserModule('src/slideshow/catalog.generated.ts','SlideshowCatalogTest')});
 const results=await page.evaluate(()=>{
  const {drawV2Frame}=(window as any).SlideshowRenderTest;
  const {migrateSlideshow}=(window as any).SlideshowSchemaTest;
  const image=document.createElement('canvas');image.width=320;image.height=480;
  const x=image.getContext('2d')!;x.fillStyle='#247468';x.fillRect(0,0,320,480);x.fillStyle='#dfb86f';x.fillRect(50,50,220,350);
  const images=new Map([['photo',image]]),results=[];
  for(const layout of (window as any).SlideshowCatalogTest.LAYOUT_CATALOG)for(const [width,height] of [[480,270],[270,480],[360,360]]){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d')!;
   const config=migrateSlideshow({schemaVersion:2,scenes:[{id:layout.id,layoutId:layout.id,photos:Array(layout.photos).fill('photo'),text:Object.fromEntries(layout.texts.map((t:any)=>[t.key,'Nguyễn Ánh & Trần Nguyệt'])),duration:5,motion:'still'}]});
   try{
    // Vẽ lại theo thời điểm: 1500 → 3500 → 1500 phải cho cùng ảnh. Dung sai ≤2/255 mỗi kênh: WebKit vẽ một canvas
    // vừa được vẽ lại và canvas dùng lại theo hai đường raster hơi khác nhau (đo được ≤2/255 ở vài trăm pixel);
    // lỗi phụ thuộc khung trước thật sẽ lệch lớn hơn nhiều.
    drawV2Frame(ctx,config,1500,images,null);const first=ctx.getImageData(0,0,width,height).data.slice();
    drawV2Frame(ctx,config,3500,images,null);drawV2Frame(ctx,config,1500,images,null);
    const again=ctx.getImageData(0,0,width,height).data;let maxDelta=0;for(let i=0;i<first.length;i++)maxDelta=Math.max(maxDelta,Math.abs(first[i]-again[i]));
    const data=ctx.getImageData(0,0,width,height).data;let low=255,high=0;
    for(let i=0;i<data.length;i+=4){low=Math.min(low,data[i]);high=Math.max(high,data[i]);}
    results.push({id:layout.id,width,height,replay:maxDelta<=2,maxDelta,visible:high-low>20});
   }catch(error){results.push({id:layout.id,width,height,error:String(error)});}
  }
  return results;
 });
 expect(results).toHaveLength(84);
 expect(results.filter(r=>r.error||!r.replay||!r.visible)).toEqual([]);
});
