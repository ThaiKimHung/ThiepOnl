import { test, expect } from '@playwright/test';
import { drawSourceScene } from '../../src/slideshow/renderers/source-draw';

function canvas() {
 const draws: number[][] = []; const text: string[] = [];
 const gradient = { addColorStop() {} };
 const ctx = new Proxy({drawImage(_image: unknown,...args:number[]){draws.push(args);},fillText(value:string){text.push(value);},measureText(value:string){return {width:value.length*10};},createLinearGradient(){return gradient;},createRadialGradient(){return gradient;}}, {get(target,key){return key in target ? (target as any)[key] : () => {};},set(target,key,value){(target as any)[key]=value;return true;}});
 return {ctx,draws,text};
}
const palette={bg:['#ffffff','#eeeeee'],accent:'#aa5555',ink:'#222222',dark:false};
const font={family:'serif',weight:400,bold:700,scale:1,italic:false};
const fonts={display:font,body:font,byId:{},scale:1};

test('source crop places a tall image at 22 percent of the vertical overflow', () => {
 const {ctx,draws}=canvas();
 drawSourceScene(ctx,{layout:'single',photos:['photo'],texts:{}},200,100,palette,fonts,()=>({width:200,height:200}));
 expect(draws[0].slice(0,4)).toEqual([0,22,200,100]);
});

test('gallery perspective draws the two side photos in strips', () => {
 const {ctx,draws}=canvas();
 drawSourceScene(ctx,{layout:'gallery3d',photos:['a','b','c'],texts:{}},800,450,palette,fonts,()=>({width:400,height:300}));
 expect(draws.length).toBe(121);
});

test('each reference layout draws with and without its photo slots', async () => {
 const { LAYOUT_CATALOG } = await import('../../src/slideshow/catalog.generated');
 for (const layout of LAYOUT_CATALOG) {
  for (const present of [false,true]) {
   const {ctx}=canvas();
   const photos=Array.from({length:layout.photos},(_,i)=>present?String(i):'');
   expect(() => drawSourceScene(ctx,{layout:layout.id,photos,texts:{}},800,450,palette,fonts,()=>({width:400,height:300})),layout.id).not.toThrow();
  }
 }
});

test('source motion clock keeps outgoing scene at end during incoming transition', async () => {
 const {sourceDynamicTimeline}=await import('../../src/slideshow/renderers/source-dynamic');
 const plan=sourceDynamicTimeline([{duration:5,transition:{id:'fade'}},{duration:4,transition:{id:'fade'}}]);
 expect(plan.starts).toEqual([0,5]);expect(plan.durs).toEqual([5,4]);expect(plan.total).toBe(9);expect(plan.tr[1]).toBe(1.28);
});

test('source card motion uses smoothstep and holds its final zoom', async () => {
 const {SourceDynamicRenderer}=await import('../../src/slideshow/renderers/source-dynamic.generated');
 let zoom=0;const gl:any=new Proxy({uniform1f(location:string,value:number){if(location==='zoom')zoom=value;}},{get(target,key){return key in target?(target as any)[key]:()=>{};}});
 const renderer:any={gl,textures:new Map([[0,{w:800,h:450,tex:{}}]]),sources:[{kind:'card'}],bg:null,width:800,height:450,photo:{p:{},u:{zoom:'zoom'}},overlays:new Map()};
 SourceDynamicRenderer.prototype.drawPhoto.call(renderer,0,2.5,5,{fb:{}},'in');expect(zoom).toBeCloseTo(1.03);
 SourceDynamicRenderer.prototype.drawPhoto.call(renderer,0,5.5,5,{fb:{}},'in');expect(zoom).toBeCloseTo(1.06);
});
