import { test, expect } from '@playwright/test';
import { referenceScenes } from '../../src/led/reference/registry';
import { migrateLedConfig } from '../../src/led/reference/config';

test('reference registry keeps three distinct source mappings and controls', () => {
  expect(referenceScenes.map(x => x.id)).toEqual(['invio:mat-ho-sao','invio:sanh-sao','invio:sao-bang']);
  expect(referenceScenes.map(x => x.sourcePage)).toEqual(['sao-roi-3.html','sao-roi-2.html','sao-roi-1.html']);
  expect(referenceScenes[0].controls.wave).toEqual({min:0,max:2.5,step:0.1,default:1});
  expect(referenceScenes[2].controls.wave).toBeUndefined();
});

test('legacy LED config preserves scene, monogram and disabled audio', () => {
  const c = migrateLedConfig({scene:'ho-sao', name1:'An',name2:'Bình',showMonogram:true,monogram:'AB'});
  expect(c.scene).toBe('ho-sao');
  expect(c.text.a).toBe('An');
  expect(c.monogram).toEqual({enabled:true,mode:'custom',text:'AB'});
  expect(c.audio).toEqual({enabled:false,source:'none',src:'',title:'',volume:0.85});
});

test('V2 audio and custom monogram survive a save-shaped round trip', () => {
  const original = migrateLedConfig({scene:'invio:sanh-sao', monogram:{enabled:false,mode:'custom',text:'XY'}, audio:{enabled:true,source:'asset',src:'/music/a.m4a',title:'A',volume:.4},fx:{density:2,rain:.4,wave:.7,spot:1.2,speed:.8}});
  expect(migrateLedConfig(JSON.parse(JSON.stringify(original)))).toEqual(original);
});

test('wedding defaults follow displayed name order and date', async () => {
  const { readLedV2 } = await import('../../src/led/reference/config');
  const wedding = { brideFirst:true, bride:{name:'Lan'}, groom:{name:'Nam'}, mainDate:'2026-12-25', led:{} } as Parameters<typeof readLedV2>[0];
  const c=readLedV2(wedding);
  expect([c.text.a,c.text.b,c.text.date]).toEqual(['Lan','Nam','25.12.2026']);
});

test('wedding_audio_source_keeps_led_volume_and_disabled_selection_is_not_loaded',async()=>{
 const {selectExportAudio}=await import('../../server/exports/audio.mjs');
 const w={music:{enabled:false,src:'/music/pachelbel-canon.m4a',title:'Canon'},led:{audio:{enabled:true,source:'wedding',src:'/unused',volume:.25}}};
 expect(selectExportAudio(w,'led')).toMatchObject({src:'/music/pachelbel-canon.m4a',volume:.25});
 expect(selectExportAudio({...w,led:{audio:{...w.led.audio,enabled:false}}},'led')).toBeNull();
});
