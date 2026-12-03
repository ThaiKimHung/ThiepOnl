import { test, expect } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

test('advanced layout changes are saved as V2 and survive reload', async ({ page }) => {
  let wedding = {...demoWedding(), slug:'slide-test', revision:0};
  await page.route('**/api/auth', route => route.fulfill({json:{required:false,ok:true}}));
  await page.route('**/api/weddings/slide-test', async route => {
    if (route.request().method() === 'PATCH') {
      const body=route.request().postDataJSON();
      wedding={...wedding,...body.changes,revision:wedding.revision+1};
    }
    await route.fulfill({json:wedding});
  });
  await page.goto('/trinh-chieu/slide-test');
  await page.getByText('Bố cục và lớp nâng cao').click();
  await page.getByLabel('Bố cục tham chiếu').selectOption('grid4');
  await expect.poll(() => (wedding.slideshow as any)?.scenes?.[0]?.layoutId).toBe('grid4');
  await page.reload();
  await page.getByText('Bố cục và lớp nâng cao').click();
  await expect(page.getByLabel('Bố cục tham chiếu')).toHaveValue('grid4');
});

test('exporting untouched default slideshow saves it before creating the job', async ({page})=>{
 let wedding={...demoWedding(),slug:'default-export',revision:0,slideshow:undefined as any};let exportBody:any;
 await page.route('**/api/auth',route=>route.fulfill({json:{required:false,ok:true}}));
 await page.route('**/api/weddings/default-export/exports',route=>{exportBody=route.request().postDataJSON();return route.fulfill({status:202,json:{id:'job-1',status:'queued',progress:0}})});
 await page.route('**/api/exports/job-1',route=>route.fulfill({json:{id:'job-1',status:'done',progress:1}}));
 await page.route('**/api/weddings/default-export',route=>{if(route.request().method()==='PATCH'){const body=route.request().postDataJSON();wedding={...wedding,...body.changes,revision:wedding.revision+1}}return route.fulfill({json:wedding})});
 await page.goto('/trinh-chieu/default-export');
 await page.getByRole('button',{name:'Xuất',exact:true}).click();
 await page.locator('.ss-side').getByRole('button',{name:'Xuất video',exact:true}).click();
 await expect.poll(()=>exportBody?.baseRevision).toBe(1);
 expect(wedding.slideshow?.scenes?.length).toBeGreaterThan(0);
});

test('font loading failure is shown instead of silently exporting fallback text', async ({page})=>{
 const wedding={...demoWedding(),slug:'font-error',revision:0};
 await page.route('**/api/auth',route=>route.fulfill({json:{required:false,ok:true}}));
 await page.route('**/api/weddings/font-error',route=>route.fulfill({json:wedding}));
 await page.route(/\.(woff2?|ttf)(\?.*)?$/,route=>route.abort());
 await page.goto('/trinh-chieu/font-error');
 await expect(page.getByText(/Không tải được kiểu chữ/)).toBeVisible({ timeout: 15000 }); // WebKit: chờ tối đa 8s rồi xác nhận bằng fonts.check
});
