import { test, expect } from '@playwright/test';
import { weddingFixture } from '../fixtures/wedding';

test('LED reference choice and text survive revision save and reload', async ({page,request,browser}) => {
 const slug=`led-check-${Date.now()}`; const wedding={...weddingFixture(),slug};
 const created=await request.post('/api/weddings',{data:wedding});expect(created.ok()).toBeTruthy();
 await page.goto(`/led/${slug}`);
 await page.getByRole('button',{name:'Mặt hồ sao Mẫu tham chiếu'}).click();
 await expect(page.getByLabel('Mật độ')).toHaveAttribute('min','0.3');
 await expect(page.getByLabel('Sóng nước')).toHaveAttribute('max','2.5');
 await page.getByLabel('Tên thứ nhất').fill('Mai An');
 await expect.poll(async()=>{const r=await request.get(`/api/weddings/${slug}`);const w=await r.json();return [w.led?.scene,w.led?.name1]}).toEqual(['invio:mat-ho-sao','Mai An']);
 await page.getByLabel('Cách hiện chữ').selectOption('cycle');
 await page.getByLabel('Vị trí X (%)').fill('10');
 await expect.poll(async()=>{const r=await request.get(`/api/weddings/${slug}`);const w=await r.json();return [w.led?.mode,w.led?.offset?.x]}).toEqual(['cycle',10]);
 await page.reload();await expect(page.getByLabel('Tên thứ nhất')).toHaveValue('Mai An');await expect(page.getByLabel('Cách hiện chữ')).toHaveValue('cycle');
 const viewer=await browser.newContext();const player=await viewer.newPage();await player.goto(`/led/${slug}/chieu`);await expect(player.locator('canvas[aria-label="Màn hình LED"]')).toBeVisible();
 await page.getByRole('button',{name:'Sảnh sao Mẫu tham chiếu'}).click();
 await expect(page.getByLabel('Ánh sáng')).toHaveAttribute('max','2');
 await expect.poll(async()=>{const r=await request.get(`/api/weddings/${slug}`);return (await r.json()).led?.scene}).toBe('invio:sanh-sao');
 await expect(player.locator('[data-scene="invio:sanh-sao"]')).toBeVisible({timeout:10_000});
 await page.getByRole('button',{name:'Sao băng Mẫu tham chiếu'}).click();
 await expect(page.getByLabel('Mật độ')).toHaveAttribute('min','0.2');
 await expect(page.locator('label').filter({hasText:'Sao băng'}).locator('input')).toHaveAttribute('max','3');
 await page.getByRole('button',{name:'Sân khấu 3 màn'}).click();
 await expect(player.locator('[data-scene="invio:sao-bang"][data-ratio="stage3"]')).toBeVisible({timeout:10_000});
 await viewer.close();
});

test('LED synth source creates playable audio without inheriting wedding music',async({page,request})=>{
 const slug=`led-synth-${Date.now()}`;const w={...weddingFixture(),slug,led:{scene:'invio:mat-ho-sao',audio:{enabled:true,source:'synth',trackId:'canon',src:'synth:canon',title:'Canon',volume:.2}}};
 expect((await request.post('/api/weddings',{data:w})).ok()).toBeTruthy();await page.goto(`/led/${slug}/chieu`);
 await expect(page.locator('audio')).toHaveAttribute('src',/^blob:/,{timeout:30000});await expect.poll(()=>page.locator('audio').evaluate((a:HTMLAudioElement)=>a.volume)).toBe(.2);
});
