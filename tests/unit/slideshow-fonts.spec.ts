import { test, expect } from '@playwright/test';
import { ensureSceneFonts } from '../../src/slideshow/engine';
test('font preparation rejects a missing selected font', async () => {
 const fonts={load:async()=>[],ready:Promise.resolve()} as unknown as FontFaceSet;
 await expect(ensureSceneFonts(['fraunces'],fonts)).rejects.toThrow('Fraunces');
});

test('source font preparation rejects a missing implicit bold face', async () => {
 const {ensureSourceFonts} = await import('../../src/slideshow/engine');
 const requested:string[]=[];
 const fonts={load:async(spec:string)=>{requested.push(spec);return spec.includes('600 40px "Cormorant SC Ref"') ? [] : [{}];},ready:Promise.resolve()} as unknown as FontFaceSet;
 await expect(ensureSourceFonts(fonts)).rejects.toThrow('Cormorant SC Ref');
 expect(requested).toContain('600 40px "Cormorant SC Ref"');
});

test('source preparation loads every implicit font weight before drawing', async () => {
 const {ensureSourceFonts} = await import('../../src/slideshow/engine');
 const requested:string[]=[];
 const fonts={load:async(spec:string)=>{requested.push(spec);return [{}];},ready:Promise.resolve()} as unknown as FontFaceSet;
 await ensureSourceFonts(fonts);
 expect(requested).toEqual(['400 40px "Great Vibes Ref"','400 40px "Lora Ref"','500 40px "Lora Ref"','700 40px "Dancing Script Ref"','500 40px "Cormorant SC Ref"','600 40px "Cormorant SC Ref"']);
});

test('legacy preparation loads all canvas font variants', async () => {
 const {ensureLegacyFonts} = await import('../../src/slideshow/engine');
 const requested:string[]=[];
 const fonts={load:async(spec:string)=>{requested.push(spec);return [{}];},ready:Promise.resolve()} as unknown as FontFaceSet;
 await ensureLegacyFonts(fonts);
 expect(requested).toEqual(['400 40px "Great Vibes"','500 40px "Cormorant Garamond"','600 40px "Cormorant Garamond"','italic 400 40px "Cormorant Garamond"','italic 500 40px "Cormorant Garamond"','500 40px "Be Vietnam Pro"','600 40px "Be Vietnam Pro"']);
});

test('legacy preparation fails when a required canvas face is missing', async () => {
 const {ensureLegacyFonts} = await import('../../src/slideshow/engine');
 const fonts={load:async(spec:string)=>spec==='italic 400 40px "Cormorant Garamond"'?[]:[{}],ready:Promise.resolve()} as unknown as FontFaceSet;
 await expect(ensureLegacyFonts(fonts)).rejects.toThrow('Cormorant Garamond');
});

function declaredFace(family:string, options:{weight?:string;style?:string;range?:string;fail?:boolean}={}) {
 return {family,weight:options.weight || '400',style:options.style || 'normal',unicodeRange:options.range || 'U+0-10FFFF',status:options.fail?'error':'loaded',load:async function(){if(options.fail)throw Error('failed');return this;}};
}
function fontSet(faces:any[], check=true) {
 return { [Symbol.iterator]:()=>faces[Symbol.iterator](),load:()=>new Promise(()=>{}),check:()=>check,ready:Promise.resolve()} as unknown as FontFaceSet;
}
test('loaded relevant subsets succeed even when FontFaceSet.load hangs', async () => {
 const faces=[declaredFace('Great Vibes Ref',{range:'U+0000-00FF, U+2000-206F'}),declaredFace('Great Vibes Ref',{range:'U+0100-1EFF'}),declaredFace('Great Vibes Ref',{range:'U+0400-04FF',fail:true})];
 const result=await Promise.race([ensureSceneFonts(['vibes'],fontSet(faces)).then(()=> 'ready'),new Promise<string>(r=>setTimeout(()=>r('timeout'),100))]);
 expect(result).toBe('ready');
});
test('font check alone cannot accept a missing family or failed relevant subset', async () => {
 await expect(ensureSceneFonts(['vibes'],fontSet([]))).rejects.toThrow('Great Vibes');
 await expect(ensureSceneFonts(['vibes'],fontSet([declaredFace('Great Vibes Ref',{range:'U+0000-00FF, U+2000-206F'}),declaredFace('Great Vibes Ref',{range:'U+0100-1EFF',fail:true})]))).rejects.toThrow('Great Vibes');
});
test('font matching chooses the nearest declared weight and rejects wrong style', async () => {
 const {ensureSourceFonts}=await import('../../src/slideshow/engine');
 const faces=[declaredFace('Great Vibes Ref'),declaredFace('Lora Ref',{weight:'400 500'}),declaredFace('Dancing Script Ref',{weight:'700'}),declaredFace('Cormorant SC Ref',{weight:'500'})];
 await expect(ensureSourceFonts(fontSet(faces))).resolves.toBeUndefined();
 faces[3].style='italic';
 await expect(ensureSourceFonts(fontSet(faces))).rejects.toThrow('Cormorant SC');
});

test('source font registry uses the source default faces and font scales', async () => {
 const {sourceFontRegistry}=await import('../../src/slideshow/engine');
 const fonts=sourceFontRegistry();
 expect(fonts.display).toMatchObject({family:'"Great Vibes Ref"',weight:400,bold:400,scale:1.3});
 expect(fonts.body).toMatchObject({family:'"Lora Ref"',weight:400,bold:500,scale:1});
 expect(fonts.byId.dancing).toMatchObject({bold:700,scale:1.12});
 expect(fonts.byId.corsc).toMatchObject({bold:600,scale:1});
 expect(fonts.scale).toBe(1.3);
});
