import { test, expect } from '@playwright/test';
import { migrateSlideshow, setSceneLayout, slideshowTimeline } from '../../src/slideshow/schema';
import { LAYOUT_CATALOG, PRESET_CATALOG, EFFECT_PACK_CATALOG, TRANSITION_CATALOG } from '../../src/slideshow/catalog.generated';

test('reference catalog has all source entries', () => {
  expect(LAYOUT_CATALOG).toHaveLength(28);
  expect(PRESET_CATALOG).toHaveLength(10);
  expect(EFFECT_PACK_CATALOG).toHaveLength(8);
  expect(TRANSITION_CATALOG).toHaveLength(21);
});
test('legacy scenes migrate without losing photo order or Vietnamese text', () => {
  const c = migrateSlideshow({preset:'album', scenes:[{id:'a',layout:'pair',photos:['one','two','three'],text:{title:'Nguyễn & Thảo',body:'Yêu thương'},duration:3,transition:'fade',motion:'auto'}], music:{src:'',title:''},aspect:'16:9',resolution:'1080p',uploads:[]});
  expect(c.scenes[0].photos.map(p => p.src)).toEqual(['one','two','three']);
  expect(c.scenes[0].textLayers.map(l => l.text)).toContain('Nguyễn & Thảo');
  const changed = setSceneLayout(c.scenes[0], 'single');
  expect(changed.photos.map(p => p.src)).toEqual(['one','two','three']);
  expect(changed.textLayers.map(l => l.text)).toContain('Yêu thương');
});
test('hidden scenes do not consume timeline duration', () => {
  const c = migrateSlideshow({scenes:[{id:'a',layout:'full',photos:[],duration:2},{id:'b',layout:'full',photos:[],duration:3,hidden:true},{id:'c',layout:'full',photos:[],duration:4}]});
  expect(slideshowTimeline(c).map(s => [s.id,s.start,s.duration])).toEqual([['a',0,2000],['c',2000,4000]]);
});

test('legacy edits preserve V2 transforms, layers and stickers', async () => {
  const { mergeLegacyConfig, toLegacyConfig } = await import('../../src/slideshow/schema');
  const initial = migrateSlideshow({scenes:[{id:'a',layout:'full',photos:['one'],text:{title:'Tên'},duration:3}]});
  initial.scenes[0].photos[0].zoom = 2;
  initial.scenes[0].stickers.push({id:'st',assetId:'heart',x:.1,y:.1,width:.1,height:.1,rotation:0,opacity:1});
  const legacy = toLegacyConfig(initial);
  legacy.scenes[0].duration = 4;
  const updated = mergeLegacyConfig(initial, legacy);
  expect(updated.scenes[0].photos[0].zoom).toBe(2);
  expect(updated.scenes[0].stickers[0].id).toBe('st');
  expect(updated.scenes[0].duration).toBe(4);
});

test('music volume survives migration and legacy editor projection', async () => {
 const {toLegacyConfig,mergeLegacyConfig}=await import('../../src/slideshow/schema');
 const config=migrateSlideshow({scenes:[{id:'a',layout:'full',photos:[],duration:2}],music:{src:'synth:canon',title:'Canon',volume:.35}});
 expect(config.music.volume).toBe(.35);
 expect(mergeLegacyConfig(config,toLegacyConfig(config)).music.volume).toBe(.35);
});

test('duration excludes hidden V2 scenes without overlapping transitions', async () => {
 const {totalDuration} = await import('../../src/slideshow/engine');
 const c=migrateSlideshow({scenes:[{id:'a',duration:2,transition:'fade'},{id:'hidden',duration:9,hidden:true},{id:'b',duration:3,transition:'fade'}]});
 expect(totalDuration(c)).toBe(5000);
 expect(slideshowTimeline(c).map(s=>s.start)).toEqual([0,2000]);
});
