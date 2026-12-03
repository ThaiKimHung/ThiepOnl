import {test} from '@playwright/test';
test('inspect WebKit font loading',async({page})=>{
 await page.goto('/');
 console.log(JSON.stringify(await page.evaluate(async()=>{
  const result=await Promise.race([document.fonts.load('400 40px "Great Vibes"','Đặng Quốc Bảo & Thu Hà ăâđêôơư 0123456789').then(f=>({loaded:f.length})).catch(e=>({error:String(e)})),new Promise(r=>setTimeout(()=>r('timeout'),9000))]);
  return {result,check:document.fonts.check('400 40px "Great Vibes"','Đặng'),faces:Array.from(document.fonts).filter(f=>f.family.includes('Great Vibes')).map(f=>({family:f.family,status:f.status,weight:f.weight,style:f.style,unicodeRange:f.unicodeRange}))};
 })));
});
