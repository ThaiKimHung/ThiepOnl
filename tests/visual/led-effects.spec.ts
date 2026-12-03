import { test, expect } from '@playwright/test';
import { browserModule } from '../helpers/browser-module';

test('all three source effects replay after backward seeks', async ({page}) => {
 await page.goto('/');
 await page.addScriptTag({content:await browserModule('src/led/reference/renderer.ts','LedRendererTest')});
 await page.addScriptTag({content:await browserModule('src/led/reference/config.ts','LedConfigTest')});
 const results=await page.evaluate(async()=>{
  const {createReferenceLedRenderer}=(window as any).LedRendererTest;
  const {migrateLedConfig}=(window as any).LedConfigTest;
  const results=[];
  for(const scene of ['invio:mat-ho-sao','invio:sanh-sao','invio:sao-bang']){
   const canvas=document.createElement('canvas');const config=migrateLedConfig({scene,seed:17,fonts:{names:'serif'}});
   const r=createReferenceLedRenderer(canvas,config,{width:320,height:180});
   await r.prepare();await r.prepareFrame(4000);r.draw(4000);const first=canvas.toDataURL();
   await r.prepareFrame(6000);r.draw(6000);const later=canvas.toDataURL();
   await r.prepareFrame(4000);r.draw(4000);const replay=canvas.toDataURL();
   results.push({scene,replay:first===replay,animated:first!==later});r.dispose();
  }
  return results;
 });
 expect(results).toEqual(['invio:mat-ho-sao','invio:sanh-sao','invio:sao-bang'].map(scene=>({scene,replay:true,animated:true})));
});
