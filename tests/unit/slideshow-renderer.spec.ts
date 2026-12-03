import { test, expect } from '@playwright/test';
import { sourceLayout } from '../../src/slideshow/renderers/source-layout';

test('duo uses source portrait stacking and landscape columns', () => {
 const portrait = sourceLayout('duo', 900, 1600);
 expect(portrait.photos).toHaveLength(2);
 expect(portrait.photos[0].x).toBeCloseTo(63);
 expect(portrait.photos[0]).toMatchObject({w:774,frame:'border'});
 expect(portrait.photos[1].y).toBeGreaterThan(portrait.photos[0].y);
 const landscape = sourceLayout('duo', 1600, 900);
 expect(landscape.photos[1].x).toBeGreaterThan(landscape.photos[0].x);
 expect(landscape.photos[1].y).toBe(landscape.photos[0].y);
});

test('all catalog layouts produce finite source geometry in three aspects', async () => {
 const { LAYOUT_CATALOG, TRANSITION_CATALOG } = await import('../../src/slideshow/catalog.generated');
 const { sourceTransitions } = await import('../../src/slideshow/renderers/source-transitions');
 for (const layout of LAYOUT_CATALOG) for (const [w,h] of [[1600,900],[900,1600],[1000,1000]]) {
  const result=sourceLayout(layout.id,w,h);
  expect(result.photos).toHaveLength(layout.photos);
  for(const rect of [...result.photos,...result.texts]) for(const key of ['x','y','w','h']) expect(Number.isFinite(rect[key]), `${layout.id}: ${key}`).toBe(true);
 }
 expect(Object.keys(sourceTransitions).sort()).toEqual(TRANSITION_CATALOG.map(t=>t.id).sort());
});

import { drawV2Frame } from '../../src/slideshow/engine';
import { migrateSlideshow } from '../../src/slideshow/schema';

function mockCanvases() {
 const crops:number[][]=[];const colors:string[]=[];const operations:string[]=[];const zooms:number[]=[];
 const make=()=>{const canvas:any={width:200,height:100};const gradient={addColorStop(_n:number,c:string){colors.push(c)}};const ctx:any=new Proxy({canvas,globalAlpha:1,drawImage(image:any,...args:number[]){if(image?.testPhoto)crops.push(args)},createLinearGradient(){return gradient},createRadialGradient(){return gradient},measureText(s:string){return {width:s.length*5}}},{get(t,k){return k in t?t[k]:()=>{}},set(t,k,v){t[k]=v;if(k==='globalCompositeOperation')operations.push(v);return true}});const gl:any=new Proxy({canvas,getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:(_p:unknown,n:string)=>n,uniform1f:(name:string,v:number)=>{if(name==='zoom')zooms.push(v)},createShader:()=>({}),createProgram:()=>({}),createTexture:()=>({}),createFramebuffer:()=>({}),createVertexArray:()=>({}),createBuffer:()=>({}),getExtension:()=>null},{get(t,k){return k in t?(t as any)[k]:()=>{};}});canvas.getContext=(kind:string)=>kind==='2d'?ctx:kind==='webgl2'?gl:null;return canvas;};
 return {make,crops,colors,operations,zooms};
}

test('outgoing photo motion remains at its end position across a transition boundary', () => {
 const mock=mockCanvases();const prior=(globalThis as any).document;(globalThis as any).document={createElement:()=>mock.make()};
 try {const cfg=migrateSlideshow({schemaVersion:2,scenes:[{id:'first',layoutId:'single',duration:5,motion:'in',photos:[{src:'photo'}]},{id:'second',layoutId:'single',duration:5,motion:'in',photos:[{src:'photo'}],transition:{id:'fade'}}]});const img={width:2000,height:1000,testPhoto:true} as any;const images=new Map([['photo',img]]);const ctx=mock.make().getContext('2d');drawV2Frame(ctx,cfg,4999,images,null);const before=mock.zooms.at(-1)!;mock.zooms.length=0;drawV2Frame(ctx,cfg,5000,images,null);expect(mock.zooms[0]).toBeCloseTo(before,3);} finally {(globalThis as any).document=prior;}
});

test('legacy colors and sepia survive a V2 scene edit with the neutral pack', () => {
 const mock=mockCanvases();const prior=(globalThis as any).document;(globalThis as any).document={createElement:()=>mock.make()};
 try {const cfg=migrateSlideshow({schemaVersion:2,effectPackId:'khong',legacy:{bg:'#123456',accent:'#abcdef',overlays:['sepia']},scenes:[{id:'one',layoutId:'intro',duration:5,motion:'still',photos:[],stickers:[{assetId:'missing',x:0,y:0,width:.1,height:.1,opacity:1,rotation:0}]}]});drawV2Frame(mock.make().getContext('2d'),cfg,1000,new Map(),null);expect(mock.colors).toContain('#123456');expect(mock.colors.some(c=>c.includes('171,205,239'))).toBe(true);expect(mock.operations).toContain('color');} finally {(globalThis as any).document=prior;}
});
