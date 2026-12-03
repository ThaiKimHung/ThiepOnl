import {test,expect} from '@playwright/test';
import {demoWedding} from '../../src/lib/defaults';

test('personal_workflow_preserves_all_modules',async({page,context,request,browser})=>{
 test.setTimeout(90000);
 const slug=`workflow-${Date.now()}`;
 const upload=await request.post('/api/upload?ext=png',{headers:{'content-type':'image/png'},data:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGYoAAAAASUVORK5CYII=','base64')});expect(upload.ok()).toBeTruthy();const photo=(await upload.json()).url;
 const w=demoWedding();w.slug=slug;w.effects={opener:'none',fx:'none'};w.music.enabled=false;w.cover=photo;w.gallery=[photo];w.led={title:'Ban đầu'};
 expect((await request.post('/api/weddings',{data:w})).ok()).toBeTruthy();
 const get=async()=> (await request.get(`/api/weddings/${slug}`)).json();
 await page.goto(`/soan/${slug}`);const led=await context.newPage();await led.goto(`/led/${slug}`);
 await page.getByRole('button',{name:/Cô dâu chú rể$/}).click();
 await Promise.all([page.getByLabel('Tên hiển thị lớn').first().fill('Nguyễn Ánh Hoàng'),led.getByLabel('Dòng tiêu đề nhỏ').fill('Lễ cưới Ánh và Nguyệt')]);
 await expect.poll(async()=>{const v=await get();return [v.groom.name,v.led.title];}).toEqual(['Nguyễn Ánh Hoàng','Lễ cưới Ánh và Nguyệt']);
 const slide=await context.newPage();await slide.goto(`/trinh-chieu/${slug}`);await slide.getByText('Bố cục và lớp nâng cao').click();await slide.getByLabel('Bố cục tham chiếu').selectOption('grid4');await expect.poll(async()=>(await get()).slideshow?.scenes[0]?.layoutId).toBe('grid4');
 await page.getByRole('button',{name:/Mẫu & hiệu ứng$/}).click();
 for(const name of ['Mộc Thư','Hương Cảng Hỷ Sự','Tinh Khôi']){await page.locator('.tpl-swatch').filter({has:page.locator('b',{hasText:name})}).first().click();await expect(page.locator('.save-state')).toContainText('Đã lưu');}
 const saved=await get();expect(saved.cover).toBe(photo);expect(saved.gallery).toEqual([photo]);expect(saved.groom.name).toBe('Nguyễn Ánh Hoàng');expect(saved.led.title).toBe('Lễ cưới Ánh và Nguyệt');expect(saved.slideshow.scenes[0].layoutId).toBe('grid4');
 const guestRes=await request.put(`/api/weddings/${slug}/guests`,{data:[{name:'Chị Ánh',side:'bride',code:'khach-anh'}]});expect(guestRes.ok()).toBeTruthy();
 const guest=await browser.newContext();const card=await guest.newPage();await card.goto(`/t/${slug}?g=khach-anh`);await expect(card.locator('.card-shell')).toBeVisible();
 const rsvp=card.locator('#rsvp');await rsvp.getByLabel('Tên của bạn').fill('Chị Ánh');await rsvp.getByRole('button',{name:'Gửi xác nhận',exact:true}).click();await expect(rsvp).toContainText('Cảm ơn bạn');
 let wishes=card.locator('#wishes');if(!await wishes.locator('textarea').count()){await wishes.getByRole('button',{name:'Viết lời chúc'}).click();wishes=card.getByRole('dialog',{name:'Gửi lời chúc'});}await wishes.getByLabel('Tên của bạn').fill('Chị Ánh');await wishes.getByLabel('Lời chúc',{exact:true}).fill('Chúc hai em trăm năm hạnh phúc!');await wishes.getByRole('button',{name:'Gửi lời chúc',exact:true}).click();await expect.poll(async()=> (await (await request.get(`/api/public/${slug}/wishes?all=1`)).json()).length).toBe(1);
 const guests=await (await request.get(`/api/weddings/${slug}/guests`)).json();expect(guests[0].lastOpenedAt).toBeTruthy();expect(guests[0].openCount).toBe(1);expect(guests[0].side).toBe('bride');
 const souvenir=await request.get(`/api/weddings/${slug}/souvenir.zip`);expect(souvenir.ok()).toBeTruthy();expect((await souvenir.body()).subarray(0,2).toString()).toBe('PK');
 const cloned=await request.post(`/api/weddings/${slug}/clone`,{data:{to:slug+'-copy'}});expect(cloned.ok()).toBeTruthy();const clone=await cloned.json();expect(clone.slideshow).toEqual(saved.slideshow);expect(clone.led).toEqual(saved.led);expect(await (await request.get(`/api/weddings/${slug}-copy/rsvps`)).json()).toEqual([]);
 const html=await (await request.get(`/t/${slug}`)).text();expect(html).toContain('property="og:title"');expect(html).toContain('Nguyễn Ánh Hoàng');await guest.close();await slide.close();await led.close();
});
