import { test, expect } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

test('gift accounts display the selected side without mixing details', async ({ page }) => {
  const wedding = demoWedding();
  wedding.effects.opener = 'none';
  wedding.sections.gift = true;
  wedding.order = ['gift'];
  wedding.gift = {
    groom: { bankCode: 'Ngân hàng A', accountNumber: '001234', accountName: 'Nhà trai', qrImage: '' },
    bride: { bankCode: 'Ngân hàng B', accountNumber: '009876', accountName: 'Nhà gái', qrImage: '' },
  };
  await page.route('**/api/weddings/gift-test', route => route.fulfill({ json: wedding }));
  await page.route('**/api/public/gift-test/**', route => route.fulfill({ json: {} }));
  await page.goto('/t/gift-test');
  await expect(page.getByText('001234')).toBeVisible();
  await page.locator('#gift').getByRole('button', { name: 'Nhà gái' }).click();
  await expect(page.getByText('009876')).toBeVisible();
  await expect(page.getByText('001234')).toHaveCount(0);
});

test('reference cover uses personal names and never inserts demo portraits', async ({ page }) => {
  const wedding = demoWedding('invio:huong-cang');
  wedding.groom.name = 'Tên Riêng Trai';
  wedding.bride.name = 'Tên Riêng Gái';
  wedding.cover = '';
  wedding.gallery = [];
  wedding.effects.opener = 'none';
  await page.route('**/api/weddings/personal-test', route => route.fulfill({ json: wedding }));
  await page.route('**/api/public/personal-test/**', route => route.fulfill({ json: {} }));
  await page.goto('/t/personal-test');
  const cover = page.locator('[data-reference-template="huong-cang"] header');
  await expect(cover.getByText('Tên Riêng Trai')).toBeVisible();
  await expect(cover.getByText('Tên Riêng Gái')).toBeVisible();
  await expect(cover.getByText('Anh Minh')).toHaveCount(0);
  await expect(cover.locator('img[alt*="Ảnh cưới"]')).toHaveCount(0);
});

test('reference template preserves user section choices and opens the source gate', async ({ page }) => {
  const wedding = demoWedding('invio:moc-thu');
  wedding.effects.opener = '';
  wedding.sections.gift = false;
  wedding.gift.groom = { bankCode: 'TEST BANK', accountNumber: '123456', accountName: 'TEST', qrImage: '' };
  wedding.order = ['events', 'rsvp', 'gift'];
  await page.route('**/api/weddings/sections-test', route => route.fulfill({ json: wedding }));
  await page.route('**/api/public/sections-test/**', route => route.fulfill({ json: {} }));
  await page.goto('/t/sections-test');
  await page.getByRole('button', { name: 'Mở thiệp' }).click();
  await expect(page.locator('#gift')).toHaveCount(0);
  await expect(page.locator('#rsvp')).toHaveCount(1);
});

test('source name and date slots honor bride-first and distinct day and month', async ({ page }) => {
  const wedding = demoWedding('invio:moc-thu');
  wedding.groom.name = 'Tên Trai'; wedding.bride.name = 'Tên Gái';
  wedding.brideFirst = true; wedding.mainDate = '2027-03-22'; wedding.effects.opener = 'none';
  await page.route('**/api/weddings/order-test', route => route.fulfill({ json: wedding }));
  await page.route('**/api/public/order-test/**', route => route.fulfill({ json: {} }));
  await page.goto('/t/order-test');
  const hero = page.locator('[data-reference-template="moc-thu"] header');
  await expect(hero.locator('[data-edit="groom.shortName"]')).toHaveText('Tên Gái');
  await expect(hero.locator('[data-edit="bride.shortName"]')).toHaveText('Tên Trai');
  // Giữ đúng dấu phân cách của nguồn ("12 . 12 . 2026").
  await expect(hero.locator('[data-edit="ev:e3.date"]')).toContainText('22 . 03 . 2027');
});

test('failed_save_keeps_editor_open_when_following_another_route',async({page})=>{
 const wedding=demoWedding();wedding.slug='leave-draft';
 await page.route('**/api/auth',r=>r.fulfill({json:{required:false,ok:true}}));
 await page.route('**/api/weddings/leave-draft',r=>r.request().method()==='PATCH'?r.abort():r.fulfill({json:wedding}));
 await page.goto('/soan/leave-draft');await page.getByRole('button',{name:/Cô dâu chú rể$/}).click();
 await page.getByLabel('Tên hiển thị lớn').first().fill('Bản sửa cần giữ');
 await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
 await expect(page).toHaveURL(/\/soan\/leave-draft$/);
 await expect(page.getByLabel('Tên hiển thị lớn').first()).toHaveValue('Bản sửa cần giữ');
 await expect(page.locator('.save-state')).toContainText('Lưu lỗi');
});

test('reference_cover_uses_the_event_named_by_its_data_slot',async({page})=>{
 const w=demoWedding('invio:toi-gian');w.effects.opener='none';w.events[0].venue='Địa điểm thứ nhất';w.events.push({...w.events[1],id:'third-event',address:'Địa chỉ tiệc cưới thứ ba'});
 await page.route('**/api/weddings/event-slot',r=>r.fulfill({json:w}));await page.route('**/api/public/event-slot/**',r=>r.fulfill({json:[]}));
 await page.goto('/t/event-slot');await expect(page.locator('[data-edit="ev:e3.address"]').first()).toHaveText('Địa chỉ tiệc cưới thứ ba');
});

test('reference_rsvp_respects_phone_and_count_options',async({page})=>{
 const w=demoWedding('invio:tinh-khoi');w.slug='rsvp-options';w.effects.opener='none';w.rsvp.askPhone=true;w.rsvp.askCount=false;let submitted:any;
 await page.route('**/api/weddings/rsvp-options',r=>r.fulfill({json:w}));
 await page.route('**/api/public/rsvp-options/rsvp',r=>{submitted=r.request().postDataJSON();return r.fulfill({json:{ok:true}})});
 await page.route('**/api/public/rsvp-options/open',r=>r.fulfill({json:{guest:null}}));await page.route('**/api/public/rsvp-options/wishes',r=>r.fulfill({json:[]}));
 await page.goto('/t/rsvp-options');const form=page.locator('#rsvp form');await form.getByLabel('Tên của bạn').fill('Khách Ánh');await form.getByLabel('Số điện thoại').fill('0901234567');await expect(form.locator('input[name=count]')).toHaveCount(0);await form.getByRole('button',{name:'Gửi xác nhận',exact:true}).click();await expect.poll(()=>submitted?.phone).toBe('0901234567');
});
